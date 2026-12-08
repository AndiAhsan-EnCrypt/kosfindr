const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const User = require('../models/User');
const { isGuest, isAuthenticated } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { sendMail, isMailerConfigured } = require('../config/mailer');

const ALLOWED_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.id', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me', 'aol.com', 'gmx.com', 'gmx.net', 'zoho.com', 'mail.com', 'yandex.com'];

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';

function baseUrl(req) {
  return (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

function googleConfigured() {
  return !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}

function googleRedirectUri(req) {
  return process.env.GOOGLE_REDIRECT_URI || `${baseUrl(req)}/auth/google/callback`;
}

function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}

function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function normalizeEmail(email) {
  return (email || '').trim().toLowerCase();
}

function validDomain(email) {
  const domain = normalizeEmail(email).split('@')[1] || '';
  return ALLOWED_DOMAINS.includes(domain);
}

function verificationEmailHtml(name, link, code) {
  return `
    <h2>Halo ${name}!</h2>
    <p>Terima kasih sudah mendaftar di <strong>KosFindr</strong>.</p>
    <p><strong>Masukkan kode ini di aplikasi KosFindr:</strong></p>
    <p style="font-size:32px;font-weight:800;letter-spacing:6px;margin:8px 0 16px;">${code || ''}</p>
    <p style="color:#555;font-size:14px;">Kode berlaku <strong>10 menit</strong>. Jangan bagikan kode ini ke siapa pun.</p>
    <hr style="border:none;border-top:1px solid #eee;margin:16px 0;">
    <p style="font-size:14px;color:#555;">Atau klik link berikut untuk verifikasi langsung (berlaku 24 jam):</p>
    <p><a href="${link}" style="display:inline-block;padding:12px 24px;background:#4361ee;color:#fff;text-decoration:none;border-radius:24px;">Verifikasi Email</a></p>
    <br><p>Salam,<br>Tim KosFindr</p>
  `;
}

function resetEmailHtml(name, link) {
  return `
    <h2>Halo ${name}!</h2>
    <p>Kami menerima permintaan untuk mengatur ulang password akun KosFindr kamu.</p>
    <p>Klik tombol di bawah ini untuk membuat password baru:</p>
    <p><a href="${link}" style="display:inline-block;padding:12px 24px;background:#4361ee;color:#fff;text-decoration:none;border-radius:24px;">Reset Password</a></p>
    <p>Atau buka link berikut:</p>
    <p><a href="${link}">${link}</a></p>
    <p>Link ini berlaku selama 1 jam. Abaikan email ini jika kamu tidak meminta reset password.</p>
    <br><p>Salam,<br>Tim KosFindr</p>
  `;
}

// Multer config untuk upload avatar
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'public', 'uploads', 'avatars')),
  filename: (req, file, cb) => {
    const uniqueName = `avatar-${Date.now()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) return cb(null, true);
    cb(new Error('Hanya file gambar (jpg, png, webp) yang diperbolehkan!'));
  }
});

// GET /login
router.get('/login', isGuest, (req, res) => {
  res.render('auth/login', { title: 'Login' });
});

// POST /login
router.post('/login', isGuest, async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { password } = req.body;
    const user = await User.findByEmail(email);

    if (!user) {
      req.flash('error', 'Email atau password salah.');
      return res.redirect('/login');
    }

    const valid = await User.verifyPassword(password, user.password);
    if (!valid) {
      if (user.provider === 'google') {
        req.flash('error', 'Akun ini terdaftar via Google. Silakan masuk dengan tombol Sign in with Google.');
      } else {
        req.flash('error', 'Email atau password salah.');
      }
      return res.redirect('/login');
    }

    if (!user.email_verified) {
      req.flash('error', 'Email belum diverifikasi. Silakan cek email atau kirim ulang verifikasi.');
      return res.redirect('/verify-email/pending?email=' + encodeURIComponent(user.email));
    }

    // Simpan session
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar
    };

    req.flash('success', `Selamat datang, ${user.name}!`);
    res.redirect('/');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Terjadi kesalahan. Silakan coba lagi.');
    res.redirect('/login');
  }
});

// GET /register
router.get('/register', isGuest, (req, res) => {
  res.render('auth/register', { title: 'Register' });
});

// POST /register
router.post('/register', isGuest, async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const email = normalizeEmail(req.body.email);
    const { password, password_confirm, phone, role } = req.body;

    // Validasi
    if (!name || !email || !password) {
      req.flash('error', 'Nama, email, dan password wajib diisi.');
      return res.redirect('/register');
    }

    // Validasi format email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      req.flash('error', 'Format email tidak valid.');
      return res.redirect('/register');
    }

    // Validasi domain email (harus provider resmi)
    if (!validDomain(email)) {
      req.flash('error', 'Gunakan email dari provider resmi (Gmail, Yahoo, Outlook, iCloud, dll.).');
      return res.redirect('/register');
    }

    if (password !== password_confirm) {
      req.flash('error', 'Konfirmasi password tidak cocok.');
      return res.redirect('/register');
    }

    if (password.length < 6) {
      req.flash('error', 'Password minimal 6 karakter.');
      return res.redirect('/register');
    }

    // Cek email sudah terdaftar
    const existing = await User.findByEmail(email);
    if (existing) {
      req.flash('error', 'Email sudah terdaftar. Silakan gunakan email lain.');
      return res.redirect('/register');
    }

    const finalRole = role === 'pemilik' ? 'pemilik' : 'mahasiswa';

    // Buat user (belum terverifikasi)
    const userId = await User.create({
      name,
      email,
      password,
      phone,
      role: finalRole,
      email_verified: false
    });

    const token = randomToken();
    const code = randomCode();
    await User.setVerificationToken(userId, token, new Date(Date.now() + 24 * 60 * 60 * 1000), code, new Date(Date.now() + 10 * 60 * 1000));
    const verifyUrl = `${baseUrl(req)}/verify-email?token=${token}`;

    if (!isMailerConfigured()) {
      return res.render('auth/verify-code', {
        title: 'Verifikasi Email',
        email,
        token,
        code,
        error: null,
        devMessage: `Mode dev: kode verifikasi kamu adalah ${code}. Masukkan kode di bawah.`
      });
    }

    sendMail({
      to: email,
      subject: 'Verifikasi Email KosFindr',
      html: verificationEmailHtml(name, verifyUrl, code)
    }).catch((e) => console.error('[Mailer] register background error:', e.message));

    res.render('auth/verify-code', {
      title: 'Verifikasi Email',
      email,
      token,
      code: '',
      error: null
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Terjadi kesalahan. Silakan coba lagi.');
    res.redirect('/register');
  }
});

// GET /verify-email - verifikasi melalui token
router.get('/verify-email', async (req, res) => {
  try {
    const token = (req.query.token || '').trim();
    if (!token) {
      return res.render('auth/verify-code', { title: 'Verifikasi Email', email: '', token: '', code: '', error: null });
    }
    const user = await User.findByVerificationToken(token);
    if (!user) {
      return res.render('auth/message', {
        title: 'Verifikasi Email',
        heading: 'Link Tidak Valid / Kedaluwarsa',
        message: 'Link verifikasi sudah tidak berlaku. Silakan minta link baru.',
        linkUrl: '/verify-email/pending',
        linkText: 'Kirim Ulang Verifikasi'
      });
    }
    await User.setVerified(user.id);
    req.flash('success', 'Email berhasil diverifikasi. Silakan login.');
    res.redirect('/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memverifikasi email.');
    res.redirect('/login');
  }
});

// POST /verify-email - verifikasi melalui kode
router.post('/verify-email', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const code = (req.body.code || '').trim();
    const user = await User.findByEmailForVerification(email);
    if (!user) {
      return res.render('auth/verify-code', { title: 'Verifikasi Email', email, token: '', code, error: 'Email tidak ditemukan.' });
    }
    if (user.email_verified) {
      req.flash('success', 'Email sudah terverifikasi. Silakan login.');
      return res.redirect('/login');
    }
    if (!user.verification_code || !user.verification_code_expires || new Date(user.verification_code_expires).getTime() < Date.now()) {
      return res.render('auth/verify-code', { title: 'Verifikasi Email', email, token: '', code, error: 'Kode sudah kedaluwarsa. Silakan kirim ulang.' });
    }
    if (user.verification_code !== code) {
      return res.render('auth/verify-code', { title: 'Verifikasi Email', email, token: '', code, error: 'Kode verifikasi salah.' });
    }
    await User.setVerified(user.id);
    req.flash('success', 'Email berhasil diverifikasi. Silakan login.');
    res.redirect('/login');
  } catch (err) {
    console.error(err);
    return res.render('auth/verify-code', { title: 'Verifikasi Email', email: '', token: '', code: '', error: 'Gagal verifikasi. Coba lagi.' });
  }
});

// GET /verify-email/pending
router.get('/verify-email/pending', (req, res) => {
  const email = normalizeEmail(req.query.email);
  if (!email) return res.redirect('/login');
  res.render('auth/verify-pending', { title: 'Verifikasi Email', email });
});

// POST /resend-verification
router.post('/resend-verification', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const user = await User.findByEmail(email);

    if (!user) {
      req.flash('error', 'Email tidak ditemukan.');
      return res.redirect('/verify-email/pending?email=' + encodeURIComponent(email));
    }
    if (user.email_verified) {
      req.flash('success', 'Email sudah terverifikasi. Silakan login.');
      return res.redirect('/login');
    }

    const token = randomToken();
    const code = randomCode();
    await User.setVerificationToken(user.id, token, new Date(Date.now() + 24 * 60 * 60 * 1000), code, new Date(Date.now() + 10 * 60 * 1000));
    const verifyUrl = `${baseUrl(req)}/verify-email?token=${token}`;
    if (!isMailerConfigured()) {
      return res.render('auth/verify-code', {
        title: 'Verifikasi Email',
        email,
        token,
        code,
        error: null,
        devMessage: `Mode dev: kode verifikasi baru kamu adalah ${code}. Masukkan kode di bawah.`
      });
    }

    sendMail({
      to: email,
      subject: 'Verifikasi Email KosFindr',
      html: verificationEmailHtml(user.name, verifyUrl, code)
    }).catch((e) => console.error('[Mailer] resend background error:', e.message));

    res.render('auth/verify-code', {
      title: 'Verifikasi Email',
      email,
      token,
      code: '',
      error: null
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal mengirim ulang verifikasi.');
    res.redirect('/login');
  }
});

// GET /forgot-password
router.get('/forgot-password', isGuest, (req, res) => {
  res.render('auth/forgot-password', { title: 'Lupa Password' });
});

// POST /forgot-password
router.post('/forgot-password', isGuest, async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const user = await User.findByEmail(email);

    if (user) {
      const token = randomToken();
      await User.setResetToken(user.id, token, new Date(Date.now() + 60 * 60 * 1000));
      const resetUrl = `${baseUrl(req)}/reset-password?token=${token}`;

      if (!isMailerConfigured()) {
        return res.render('auth/message', {
          title: 'Lupa Password',
          heading: 'Link Reset Password (Mode Dev)',
          message: 'SMTP belum dikonfigurasi. Untuk pengujian, gunakan link reset password di bawah ini (link juga dicetak di console server).',
          linkUrl: resetUrl,
          linkText: 'Reset Password Sekarang'
        });
      }

      // Kirim email di background agar halaman tidak loading lama
      sendMail({
        to: email,
        subject: 'Reset Password KosFindr',
        html: resetEmailHtml(user.name, resetUrl)
      }).catch((e) => console.error('[Mailer] forgot-password background error:', e.message));
    }

    res.render('auth/message', {
      title: 'Lupa Password',
      heading: 'Cek Email Kamu',
      message: `Jika email ${email} terdaftar, kami sudah mengirim link reset password (jika SMTP sudah diatur). Cek juga folder spam.`,
      linkUrl: '/login',
      linkText: 'Kembali ke Login'
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memproses lupa password.');
    res.redirect('/forgot-password');
  }
});

// GET /reset-password
router.get('/reset-password', isGuest, async (req, res) => {
  try {
    const token = (req.query.token || '').trim();
    if (!token) {
      return res.render('auth/message', {
        title: 'Reset Password',
        heading: 'Link Tidak Valid',
        message: 'Token reset password tidak ditemukan.',
        linkUrl: '/forgot-password',
        linkText: 'Minta Link Baru'
      });
    }
    const user = await User.findByResetToken(token);
    if (!user) {
      return res.render('auth/message', {
        title: 'Reset Password',
        heading: 'Link Kedaluwarsa',
        message: 'Link reset password sudah tidak berlaku. Silakan minta link baru.',
        linkUrl: '/forgot-password',
        linkText: 'Minta Link Baru'
      });
    }
    res.render('auth/reset-password', { title: 'Reset Password', token });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat halaman reset password.');
    res.redirect('/login');
  }
});

// POST /reset-password
router.post('/reset-password', isGuest, async (req, res) => {
  try {
    const token = (req.body.token || '').trim();
    const { password, password_confirm } = req.body;
    const user = await User.findByResetToken(token);

    if (!user) {
      return res.render('auth/message', {
        title: 'Reset Password',
        heading: 'Link Kedaluwarsa',
        message: 'Link reset password sudah tidak berlaku. Silakan minta link baru.',
        linkUrl: '/forgot-password',
        linkText: 'Minta Link Baru'
      });
    }
    if (!password || password.length < 6) {
      req.flash('error', 'Password minimal 6 karakter.');
      return res.redirect('/reset-password?token=' + encodeURIComponent(token));
    }
    if (password !== password_confirm) {
      req.flash('error', 'Konfirmasi password tidak cocok.');
      return res.redirect('/reset-password?token=' + encodeURIComponent(token));
    }

    await User.updatePassword(user.id, password);
    req.flash('success', 'Password berhasil diubah. Silakan login.');
    res.redirect('/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal mengubah password.');
    res.redirect('/login');
  }
});

// GET /auth/google - mulai login Google
router.get('/auth/google', isGuest, (req, res) => {
  if (!googleConfigured()) {
    req.flash('error', 'Sign in with Google belum dikonfigurasi. Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di .env.');
    return res.redirect('/login');
  }
  const state = randomToken();
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(req),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account'
  });
  req.session.oauthState = state;
  req.session.save((err) => {
    if (err) {
      console.error(err);
      req.flash('error', 'Gagal memulai login Google.');
      return res.redirect('/login');
    }
    res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
  });
});

// GET /auth/google/callback
router.get('/auth/google/callback', isGuest, async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (error) {
      req.flash('error', 'Login Google dibatalkan.');
      return res.redirect('/login');
    }
    if (!code || !state || !req.session.oauthState || state !== req.session.oauthState) {
      req.flash('error', 'Sesi login Google tidak valid. Silakan coba lagi.');
      return res.redirect('/login');
    }
    delete req.session.oauthState;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: googleRedirectUri(req),
        grant_type: 'authorization_code'
      })
    });
    const tokens = await tokenRes.json();
    if (!tokens.access_token) {
      console.error('[Google] Token exchange gagal:', tokens);
      req.flash('error', 'Gagal masuk dengan Google. Silakan coba lagi.');
      return res.redirect('/login');
    }

    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` }
    });
    const info = await infoRes.json();
    const email = normalizeEmail(info.email);
    if (!email) {
      req.flash('error', 'Email Google tidak tersedia.');
      return res.redirect('/login');
    }

    let user = await User.findByEmail(email);
    if (!user) {
      const userId = await User.create({
        name: info.name || email.split('@')[0],
        email,
        password: crypto.randomBytes(24).toString('hex'),
        phone: null,
        role: 'mahasiswa',
        email_verified: false,
        google_id: info.sub,
        provider: 'google'
      });
      user = await User.findById(userId);
    } else {
      await User.linkGoogle(user.id, info.sub);
      user.email_verified = user.email_verified || 0;
    }

    // Wajib verifikasi via email (kirim link verifikasi dari aplikasi)
    if (!user.email_verified) {
      const token = randomToken();
      const code = randomCode();
      await User.setVerificationToken(user.id, token, new Date(Date.now() + 24 * 60 * 60 * 1000), code, new Date(Date.now() + 10 * 60 * 1000));
      const verifyUrl = `${baseUrl(req)}/verify-email?token=${token}`;

      if (!isMailerConfigured()) {
        return res.render('auth/verify-code', {
          title: 'Verifikasi Email',
          email,
          token,
          code,
          error: null,
          devMessage: `Mode dev: kode verifikasi kamu adalah ${code}. Masukkan kode di bawah.`
        });
      }

      sendMail({
        to: email,
        subject: 'Verifikasi Email KosFindr (Login Google)',
        html: verificationEmailHtml(user.name || info.name || 'Pengguna', verifyUrl, code)
      }).catch((e) => console.error('[Mailer] google verify background error:', e.message));

      return res.render('auth/verify-code', {
        title: 'Verifikasi Email',
        email,
        token,
        code: '',
        error: null
      });
    }

    req.session.user = {
      id: user.id,
      name: user.name || info.name,
      email: user.email || email,
      role: user.role || 'mahasiswa',
      avatar: user.avatar || 'default-avatar.png'
    };
    req.flash('success', `Selamat datang, ${req.session.user.name}!`);
    res.redirect('/');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal masuk dengan Google.');
    res.redirect('/login');
  }
});

// GET /logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

// GET /profile
router.get('/profile', isAuthenticated, async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    res.render('profile', { title: 'Profil Saya', profileUser: user });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat profil.');
    res.redirect('/');
  }
});

// POST /profile
router.post('/profile', isAuthenticated, upload.single('avatar'), async (req, res) => {
  try {
    const { name, email, phone, password, password_confirm } = req.body;
    const updateData = { name, email, phone };

    if (password) {
      if (password !== password_confirm) {
        req.flash('error', 'Konfirmasi password tidak cocok.');
        return res.redirect('/profile');
      }
      updateData.password = password;
    }

    if (req.file) {
      // Hapus avatar lama (kecuali default)
      const oldUser = await User.findById(req.session.user.id);
      if (oldUser && oldUser.avatar && oldUser.avatar !== 'default-avatar.png') {
        const oldPath = path.join(__dirname, '..', 'public', 'uploads', 'avatars', oldUser.avatar);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      updateData.avatar = req.file.filename;
    }

    await User.update(req.session.user.id, updateData);

    // Update session
    req.session.user.name = name;
    req.session.user.email = email;
    if (req.file) req.session.user.avatar = req.file.filename;

    req.flash('success', 'Profil berhasil diperbarui.');
    res.redirect('/profile');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memperbarui profil.');
    res.redirect('/profile');
  }
});

module.exports = router;
