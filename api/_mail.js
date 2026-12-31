const nodemailer = require("nodemailer");

function getTransport() {
  const user = process.env.GMAIL_USER;
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (user && pass) {
    return nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass }
    });
  }
  return null;
}

async function sendMail(to, subject, html) {
  const transport = getTransport();
  if (transport) {
    return transport.sendMail({
      from: { name: "GOVINTEL", address: process.env.GMAIL_USER },
      to,
      subject,
      html
    });
  }

  const key = process.env.RESEND_API_KEY;
  const rawFrom = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  if (!key || !rawFrom) throw new Error("No email provider is configured.");
  const from = rawFrom.includes("<") ? rawFrom : "GOVINTEL <" + rawFrom + ">";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html })
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Resend " + response.status + ": " + String(body.message || body.name || "delivery rejected").slice(0, 180));
  return body;
}

module.exports = { sendMail };
