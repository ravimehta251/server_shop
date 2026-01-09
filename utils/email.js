const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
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