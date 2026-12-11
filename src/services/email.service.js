const nodemailer = require('nodemailer');
require('../config/env');

let transporter;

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

async function sendEmail({ to, subject, text }) {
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
