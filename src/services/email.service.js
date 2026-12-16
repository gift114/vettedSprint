const nodemailer = require('nodemailer');
const config = require('../config/env');

let transporter;

function getTransporter() {
  if (process.env.NODE_ENV === 'test') {
    throw new Error('Real SMTP delivery is disabled during tests');
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      requireTLS: true,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.password,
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
      name: config.smtp.fromName,
      address: config.smtp.fromEmail,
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
