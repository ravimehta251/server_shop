const nodemailer = require('nodemailer');

// Brevo SMTP configuration using the keys provided in your .env
const transporter = nodemailer.createTransport({
  host: process.env.BREVO_SMTP_HOST || 'smtp-relay.brevo.com',
  port: parseInt(process.env.BREVO_SMTP_PORT) || 587,
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.BREVO_SMTP_USER, // e.g., 9fc4cc001@smtp-brevo.com
    pass: process.env.BREVO_API_KEY,  // Your xsmtpsib- key works as the SMTP password
  },
});

/**
 * Generic function to send email via Brevo SMTP
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} html - Email content in HTML
 */
const sendEmail = async (to, subject, html) => {
  if (!process.env.BREVO_API_KEY || !process.env.BREVO_SMTP_USER) {
    console.warn('Brevo SMTP credentials missing; skipping email.');
    return null;
  }

  const mailOptions = {
    from: `"${process.env.SENDER_NAME || 'IntimaWell'}" <${process.env.SENDER_EMAIL || process.env.BREVO_SMTP_USER}>`,
    to,
    subject,
    html,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    // console.log('Email sent successfully:', info.messageId);
    return info;
  } catch (err) {
    console.error('Email sending failed:', err);
    return null;
  }
};

module.exports = { sendEmail };