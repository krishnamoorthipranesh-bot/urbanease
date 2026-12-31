// Vercel serverless endpoint: only an already-authorized staff member can grant Admin access.
const SUPABASE_URL = process.env.SUPABASE_URL || "https://xovjlxrlskxkvzvencwb.supabase.co";
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "sb_publishable_m8dh9Jh3K5FqDhMsJpEBew_ScOO7gI0";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!SERVICE_KEY) return res.status(500).json({ error: "Admin invitation is not configured on the server." });
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in as an authorized Admin first." });

  try {
    // Verify the caller's JWT with Supabase Auth; never trust a client-supplied user ID or role.
    const callerResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + token }
    });
    if (!callerResponse.ok) return res.status(401).json({ error: "Your session is invalid. Please sign in again." });
    const caller = await callerResponse.json();

    // Verify that the caller is already in staff_users using their own JWT and existing RLS rules.
    const membershipResponse = await fetch(SUPABASE_URL + "/rest/v1/staff_users?select=role&user_id=eq." + encodeURIComponent(caller.id), {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + token }
    });
    if (!membershipResponse.ok) return res.status(403).json({ error: "Could not verify Admin permission." });
    const memberships = await membershipResponse.json();
    if (!Array.isArray(memberships) || !memberships.some(member => member.role === "admin")) return res.status(403).json({ error: "Only an existing Admin can add another Admin." });

    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (email === String(caller.email || "").toLowerCase()) return res.status(409).json({ error: "This email already has Admin access." });

    const adminHeaders = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" };
    // If the email already has an Auth account, grant that account access. Otherwise send an invitation.
    let targetUser = null;
    const usersResponse = await fetch(SUPABASE_URL + "/auth/v1/admin/users?page=1&per_page=1000", { headers: adminHeaders });
    if (!usersResponse.ok) return res.status(502).json({ error: "Could not check existing accounts. Please try again." });
    const usersPayload = await usersResponse.json();
    const users = Array.isArray(usersPayload) ? usersPayload : usersPayload.users;
    if (Array.isArray(users)) targetUser = users.find(user => String(user.email || "").toLowerCase() === email) || null;

    let invited = false;
    if (!targetUser) {
      const redirectTo = "https://urbanease-krishnamoorthipranesh-2865.vercel.app/set-password.html";
      const inviteResponse = await fetch(SUPABASE_URL + "/auth/v1/invite?redirect_to=" + encodeURIComponent(redirectTo), {
        method: "POST", headers: adminHeaders, body: JSON.stringify({ email })
      });
      const invitePayload = await inviteResponse.json().catch(() => ({}));
      if (!inviteResponse.ok) return res.status(inviteResponse.status === 422 ? 409 : 502).json({ error: invitePayload.msg || invitePayload.message || "Invitation could not be sent. Check Supabase email settings or whether this email is already registered." });
      targetUser = invitePayload;
      invited = true;
    }
    if (!targetUser?.id) return res.status(502).json({ error: "Supabase did not return the invited user's account ID." });

    const grantResponse = await fetch(SUPABASE_URL + "/rest/v1/staff_users?on_conflict=user_id", {
      method: "POST",
      headers: { ...adminHeaders, Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: targetUser.id })
    });
    if (!grantResponse.ok) return res.status(502).json({ error: invited ? "Invitation was created, but Admin access could not be saved. Contact the site administrator." : "Could not grant Admin access. Please try again." });
    return res.status(200).json({ ok: true, invited });
  } catch (error) {
    return res.status(500).json({ error: "Unexpected server error while adding Admin." });
  }
};
