const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_PORT == 465, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  },
  tls: {
    rejectUnauthorized: false // Helps with connection issues on some hosts
  }
});

const sendOrderConfirmation = async (to, subject, html) => {
  if (!process.env.SMTP_USER) {
    console.warn('SMTP not configured; skipping email.');
    return null;
  }
  const info = await transporter.sendMail({
    from: process.env.FROM_EMAIL,
    to,
    subject,
    html
  });
  return info;
};

module.exports = { sendOrderConfirmation };