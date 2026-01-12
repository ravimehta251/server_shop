const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const sendEmail = async (to, subject, html) => {
  try {
    const info = await transporter.sendMail({
      from: `"${process.env.SENDER_NAME || 'IntimaWell'}" <${process.env.EMAIL_FROM}>`,
      to,
      subject,
      html,
    });
    console.log(`✅ EMAIL SUCCESS: Sent to ${to} [MessageID: ${info.messageId}]`);
    return info;
  } catch (error) {
    console.error('❌ EMAIL ERROR:', error);
    return null;
  }
};

module.exports = { sendEmail, transporter };