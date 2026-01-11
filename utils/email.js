const SibApiV3Sdk = require('sib-api-v3-sdk');

// Brevo API configuration (Render safe - uses HTTPS instead of SMTP ports)
const client = SibApiV3Sdk.ApiClient.instance;
const apiKey = client.authentications['api-key'];
apiKey.apiKey = process.env.BREVO_API_KEY;

const transactionalEmailsApi = new SibApiV3Sdk.TransactionalEmailsApi();

/**
 * Generic function to send email via Brevo API SDK
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} html - Email content in HTML
 */
const sendEmail = async (to, subject, html) => {
  if (!process.env.BREVO_API_KEY) {
    console.warn('Brevo API key missing (BREVO_API_KEY); skipping email.');
    return null;
  }

  const sendSmtpEmail = new SibApiV3Sdk.SendSmtpEmail();

  sendSmtpEmail.sender = {
    name: process.env.SENDER_NAME || "IntimaWell",
    email: process.env.SENDER_EMAIL || "ravi7481081raj25@gmail.com"
  };
  sendSmtpEmail.to = [{ email: to }];
  sendSmtpEmail.subject = subject;
  sendSmtpEmail.htmlContent = html;

  try {
    const data = await transactionalEmailsApi.sendTransacEmail(sendSmtpEmail);
    // console.log('Email sent successfully via API:', data.messageId);
    return data;
  } catch (err) {
    // Detailed error logging for easier debugging
    console.error('Email sending failed via API:', err.response ? err.response.text : err.message);
    return null;
  }
};

module.exports = { sendEmail };