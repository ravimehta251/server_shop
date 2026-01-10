const { Resend } = require('resend');

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const sendOrderConfirmation = async (to, subject, html) => {
  if (!resend) {
    console.warn('Resend API key missing; skipping email.');
    return null;
  }

  try {
    const { data, error } = await resend.emails.send({
      from: process.env.FROM_EMAIL || 'onboarding@resend.dev',
      to: [to],
      subject,
      html,
    });

    if (error) {
      console.error('Resend Error:', error);
      return null;
    }

    return data;
  } catch (err) {
    console.error('Email sending failed:', err);
    return null;
  }
};

module.exports = { sendOrderConfirmation };