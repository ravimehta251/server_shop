const https = require('https');

/**
 * FINAL BREVO EMAIL SERVICE (REST API VERSION)
 * -------------------------------------------
 * This version uses the Brevo HTTP API instead of SMTP.
 * This is the ONLY reliable way to send emails on Render or Vercel
 * because they block standard SMTP ports (587, 465).
 * 
 * REQUIRED ENV VARIABLES:
 * 1. BREVO_API_KEY: Your V3 API Key (MUST start with xkeysib-)
 * 2. SENDER_EMAIL: Your verified sender email in Brevo.
 * 3. SENDER_NAME: The name users will see as the sender (e.g., IntimaWell).
 */

const sendEmail = async (to, subject, html) => {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.SENDER_EMAIL || "ravi7481081raj25@gmail.com";
  const senderName = process.env.SENDER_NAME || "IntimaWell";

  // 1. Validation
  if (!apiKey) {
    console.error('❌ EMAIL ERROR: BREVO_API_KEY is missing in .env');
    return null;
  }

  if (apiKey.startsWith('xsmtpsib')) {
    console.error('❌ EMAIL ERROR: You are using an SMTP key (xsmtpsib). You MUST use a V3 API Key (xkeysib-) for the API method.');
    return null;
  }

  // 2. Prepare Payload
  const data = JSON.stringify({
    sender: { name: senderName, email: senderEmail },
    to: [{ email: to }],
    subject: subject,
    htmlContent: html
  });

  // 3. API Options
  const options = {
    hostname: 'api.brevo.com',
    port: 443,
    path: '/v3/smtp/email',
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(data)
    }
  };


  // 4. Execution
  return new Promise((resolve) => {
    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          console.log(`✅ EMAIL SUCCESS: Sent to ${to} [Subject: ${subject}]`);
          resolve(JSON.parse(body));
        } else {
          console.error(`❌ BREVO API ERROR (${res.statusCode}):`, body);
          resolve(null);
        }
      });
    });

    req.on('error', (err) => {
      console.error('❌ HTTPS NETWORK ERROR:', err.message);
      resolve(null);
    });

    req.write(data);
    req.end();
  });
};

module.exports = { sendEmail };