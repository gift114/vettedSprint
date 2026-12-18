const nodemailer = require('nodemailer');
require('../config/env');

const EMAIL_API_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const EMAIL_API_TIMEOUT_MS = 10000;

let transporter;

function usesEmailApi() {
  return Boolean(process.env.BREVO_API_KEY);
}

function getTransporter() {
  if (process.env.NODE_ENV === 'test') {
    throw new Error('Real SMTP delivery is disabled during tests');
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: process.env.SMTP_SECURE === 'true',
      requireTLS: true,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 30000,
    });
  }

  return transporter;
}

// Sends over HTTPS (port 443) for hosts that block outbound SMTP,
// such as the free plans of Railway and Render.
async function sendWithEmailApi({ to, subject, text }) {
  const response = await fetch(EMAIL_API_ENDPOINT, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': process.env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: {
        name: process.env.SMTP_FROM_NAME || 'Skills Assessment Platform',
        email: process.env.SMTP_FROM_EMAIL,
      },
      to: [{ email: to }],
      subject,
      textContent: text,
    }),
    signal: AbortSignal.timeout(EMAIL_API_TIMEOUT_MS),
  });

  if (!response.ok) {
    // The response body is deliberately not copied into the error so that
    // recipient details never reach the logs.
    const error = new Error('Email API request failed');
    error.code = `EMAIL_API_${response.status}`;
    throw error;
  }

  return response.json().catch(() => ({}));
}

async function sendEmail({ to, subject, text }) {
  if (usesEmailApi()) {
    return sendWithEmailApi({ to, subject, text });
  }

  return getTransporter().sendMail({
    from: {
      name: process.env.SMTP_FROM_NAME,
      address: process.env.SMTP_FROM_EMAIL,
    },
    to,
    subject,
    text,
  });
}

async function sendVerificationCode(email, code) {
  return sendEmail({
    to: email,
    subject: 'Verify your Skills Assessment account',
    text: [
      'Welcome to the Skills Assessment Platform.',
      '',
      `Your verification code is: ${code}`,
      '',
      'This code expires in 10 minutes.',
      'Do not share this code with anyone.',
      '',
      'If you did not register, ignore this email.',
    ].join('\n'),
  });
}

module.exports = {
  sendEmail,
  sendVerificationCode,
};
