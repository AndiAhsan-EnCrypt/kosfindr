const nodemailer = require('nodemailer');

// Konfigurasi SMTP dari env (opsional/fallback)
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
  // Prioritas 1: Brevo (HTTPS API, bebas domain untuk verifikasi pengirim di akun Brevo)
  if (process.env.BREVO_API_KEY) {
    try {
      const fromEmail = process.env.MAIL_FROM_EMAIL || process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER || 'noreply@kosfindr.local';
      const fromName = process.env.MAIL_FROM_NAME || process.env.BREVO_SENDER_NAME || 'KosFindr';
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: to }],
          subject,
          htmlContent: html
        })
      });
      if (!res.ok) {
        const text = await res.text();
        console.error('[Mailer] Brevo gagal:', res.status, text);
        return false;
      }
      console.log('[Mailer] Email terkirim (Brevo):', subject, '->', to);
      return true;
    } catch (err) {
      console.error('[Mailer] Gagal kirim email (Brevo):', err.message);
      return false;
    }
  }

  // Prioritas 2: Resend API (HTTPS)
  if (process.env.RESEND_API_KEY) {
    try {
      const from = process.env.MAIL_FROM || process.env.SMTP_FROM || 'KosFindr <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ from, to, subject, html })
      });
      if (!res.ok) {
        const text = await res.text();
        console.error('[Mailer] Resend gagal:', res.status, text);
        return false;
      }
      console.log('[Mailer] Email terkirim (Resend):', subject, '->', to);
      return true;
    } catch (err) {
      console.error('[Mailer] Gagal kirim email (Resend):', err.message);
      return false;
    }
  }

  // Fallback: SMTP (Nodemailer)
  if (!process.env.SMTP_USER) {
    console.log('[Mailer] Email tidak dikirim (belum ada BREVO_API_KEY/RESEND_API_KEY/SMTP_USER):', subject, '->', to);
    return false;
  }
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      html
    });
    console.log('[Mailer] Email terkirim (SMTP):', subject, '->', to);
    return true;
  } catch (err) {
    console.error('[Mailer] Gagal kirim email (SMTP):', err.message);
    return false;
  }
}

function isMailerConfigured() {
  return !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY || process.env.SMTP_USER);
}

module.exports = { sendMail, isMailerConfigured };