// Public complaint intake. Persist the complaint first; email delivery must never block submission.
const U = process.env.SUPABASE_URL || "https://xovjlxrlskxkvzvencwb.supabase.co";
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const { sendMail } = require("./_mail");
const SITE = "https://urbanease-flax.vercel.app";

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"]/g, function (character) {
    const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" };
    return replacements[character];
  });
}
function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

module.exports = async function (req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!K) return res.status(503).json({ error: "Complaint database service is not configured." });

  try {
    const b = req.body || {};
    const category = String(b.category || "").trim();
    const priority = String(b.priority || "Normal");
    const title = String(b.title || "").trim();
    const description = String(b.description || "").trim();
    const location = String(b.location || "").trim();
    const reporterEmail = String(b.reporter_email || "").trim().toLowerCase();

    if (category.length < 2 || category.length > 80 ||
        !["Normal", "High", "Urgent", "Critical"].includes(priority) ||
        title.length < 3 || title.length > 120 ||
        description.length < 5 || description.length > 2000 ||
        location.length < 2 || location.length > 300 ||
        !validEmail(reporterEmail)) {
      return res.status(400).json({ error: "Please check the required report fields." });
    }

    const referenceCode = String(b.reference_code || "");
    if (!/^UE-[A-F0-9]{10}$/.test(referenceCode)) {
      return res.status(400).json({ error: "Invalid complaint reference." });
    }

    const headers = {
      apikey: K,
      Authorization: "Bearer " + K,
      "Content-Type": "application/json"
    };
    const payload = {
      reference_code: referenceCode,
      category: category,
      priority: priority,
      title: title,
      description: description,
      location: location,
      reporter_email: reporterEmail,
      ward: b.ward || null,
      landmark: b.landmark || null,
      contact_phone: b.contact_phone || null,
      image_urls: Array.isArray(b.image_urls) ? b.image_urls.slice(0, 3) : []
    };

    const inserted = await fetch(U + "/rest/v1/complaints", {
      method: "POST",
      headers: Object.assign({}, headers, { Prefer: "return=representation" }),
      body: JSON.stringify(payload)
    });
    const rows = await inserted.json().catch(function () { return []; });
    if (!inserted.ok || !Array.isArray(rows) || !rows[0]) {
      console.error("Complaint insert failed", inserted.status, JSON.stringify(rows).slice(0, 1200));
      return res.status(502).json({ error: "Could not save the complaint. Please try again." });
    }

    const complaint = rows[0];
    if ((!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) && !process.env.RESEND_API_KEY) {
      console.error("Complaint saved but Admin email settings are incomplete.");
      return res.status(201).json({
        ok: true,
        reference_code: complaint.reference_code,
        emails_sent: 0,
        email_failures: 0,
        warning: "Complaint saved. Admin email notification is temporarily unavailable."
      });
    }

    let recipients = [];
    try {
      const results = await Promise.all([
        fetch(U + "/rest/v1/staff_users?select=user_id&role=eq.admin", { headers: headers }),
        fetch(U + "/auth/v1/admin/users?page=1&per_page=1000", { headers: headers })
      ]);
      const admins = results[0].ok ? await results[0].json() : [];
      const userPayload = results[1].ok ? await results[1].json() : {};
      const users = Array.isArray(userPayload) ? userPayload : (userPayload.users || []);
      recipients = admins.map(function (admin) {
        const user = users.find(function (item) { return item.id === admin.user_id; });
        return user && user.email;
      }).filter(validEmail);
      recipients.push(reporterEmail, "krishnamoorthipranesh@gmail.com");
      recipients = Array.from(new Set(recipients.map(function (email) { return email.toLowerCase(); })));
    } catch (lookupError) {
      console.error("Admin recipient lookup failed", lookupError);
    }

    if (!recipients.length) {
      return res.status(201).json({
        ok: true,
        reference_code: complaint.reference_code,
        emails_sent: 0,
        email_failures: 0,
        warning: "Complaint saved, but no Admin email recipients were found."
      });
    }

    const adminHtml = "<div style='font-family:Arial,sans-serif;background:#f2f6f8;padding:24px;color:#203044'><div style='max-width:680px;margin:auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #dce5e9'><header style='background:#173b61;color:#fff;padding:22px'><b>GOVINTEL · ADMIN ALERT</b><h2 style='margin:10px 0 0'>New public complaint received</h2></header><main style='padding:24px'><p>A new complaint has been submitted and is awaiting Admin review.</p><p><b>Reference:</b> " + escapeHtml(complaint.reference_code) + "</p><p><b>Category:</b> " + escapeHtml(complaint.category) + "</p><p><b>Priority:</b> " + escapeHtml(complaint.priority) + "</p><p><b>Issue:</b> " + escapeHtml(complaint.title) + "</p><p><b>Description:</b><br>" + escapeHtml(complaint.description) + "</p><p><b>Location:</b> " + escapeHtml(complaint.location) + "</p><p><b>Reporter email:</b> " + escapeHtml(complaint.reporter_email) + "</p><p><a href='" + SITE + "/admin.html'>Open Admin Dashboard</a></p><small>This is an automated GOVINTEL notification, not an official government communication.</small></main></div></div>";
    const reporterHtml = "<div style='font-family:Arial,sans-serif;background:#f2f6f8;padding:24px;color:#203044'><div style='max-width:680px;margin:auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #dce5e9'><header style='background:#173b61;color:#fff;padding:22px'><b>GOVINTEL · REPORT RECEIVED</b><h2 style='margin:10px 0 0'>Your report was submitted successfully</h2></header><main style='padding:24px'><p>We have received your report and it is awaiting review.</p><p><b>Reference:</b> " + escapeHtml(complaint.reference_code) + "</p><p><b>Issue:</b> " + escapeHtml(complaint.title) + "</p><p><b>Location:</b> " + escapeHtml(complaint.location) + "</p><p>You will receive another email when its status changes.</p><p><a href='" + SITE + "/track.html'>Track your report</a></p><small>This is an automated GOVINTEL notification, not an official government communication.</small></main></div></div>";
    const outcomes = await Promise.allSettled(recipients.map(function (to) {
      const isReporter = to.toLowerCase() === reporterEmail;
      return sendMail(to, isReporter ? "GOVINTEL · Report received " + complaint.reference_code : "GOVINTEL · New complaint " + complaint.reference_code, isReporter ? reporterHtml : adminHtml);
    }));
    const failed = outcomes.filter(function (outcome) { return outcome.status === "rejected"; }).length;
    if (failed) console.error("Admin notification delivery failures", failed, "of", recipients.length);

    // Always return success once the complaint is safely stored, even if email delivery needs attention.
    return res.status(201).json({
      ok: true,
      reference_code: complaint.reference_code,
      emails_sent: outcomes.length - failed,
      email_failures: failed,
      warning: failed ? "Complaint saved, but one or more Admin emails could not be sent. The report is safely recorded." : null
    });
  } catch (error) {
    console.error("Complaint submission failed", error);
    return res.status(500).json({ error: "Complaint submission failed. Please try again." });
  }
};
