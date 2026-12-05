const nodemailer = require('nodemailer');

// Konfigurasi SMTP dari env (opsional)
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  } : undefined
});

// Kirim email (tidak melempar error ke caller)
async function sendMail({ to, subject, html }) {
  if (!process.env.SMTP_USER) {
    console.log('[Mailer] SMTP belum dikonfigurasi, email tidak dikirim:', subject, '->', to);
    return false;
  }
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      html
    });
    console.log('[Mailer] Email terkirim:', subject, '->', to);
    return true;
  } catch (err) {
    console.error('[Mailer] Gagal kirim email:', err.message);
    return false;
  }
}

function isMailerConfigured() {
  return !!process.env.SMTP_USER;
}

module.exports = { sendMail, isMailerConfigured };