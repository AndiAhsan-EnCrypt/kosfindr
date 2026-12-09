const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Booking = require('../models/Booking');
const Kos = require('../models/Kos');
const { isAuthenticated, isPemilik } = require('../middleware/auth');

const DP_PERCENT = 0.3;

// Upload bukti transfer DP
const proofDir = path.join(__dirname, '..', 'public', 'uploads', 'booking');
if (!fs.existsSync(proofDir)) fs.mkdirSync(proofDir, { recursive: true });

const proofStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, proofDir),
  filename: (req, file, cb) => {
    const uniqueName = `dp-${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, uniqueName);
  }
});
const uploadProof = multer({
  storage: proofStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) return cb(null, true);
    cb(new Error('Bukti transfer harus berupa gambar (jpg, png, webp).'));
  }
});

// Upload KTP
const ktpDir = path.join(__dirname, '..', 'public', 'uploads', 'ktp');
if (!fs.existsSync(ktpDir)) fs.mkdirSync(ktpDir, { recursive: true });
const ktpStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, ktpDir),
  filename: (req, file, cb) => {
    const uniqueName = `ktp-${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, uniqueName);
  }
});
const uploadKtp = multer({
  storage: ktpStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) return cb(null, true);
    cb(new Error('Foto KTP harus berupa gambar (jpg, png, webp).'));
  }
});

function formatLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addMonths(dateStr, months) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setMonth(d.getMonth() + months);
  return formatLocalDate(d);
}

function addYears(dateStr, years) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setFullYear(d.getFullYear() + years);
  return formatLocalDate(d);
}

// POST /booking/apply - step 1: simpan data awal ke session lalu ke step 2
router.post('/apply', isAuthenticated, async (req, res) => {
  try {
    const { kos_id, rooms_count, duration_type, duration_count, start_date } = req.body;
    const kos = await Kos.findById(kos_id);
    if (!kos || kos.status !== 'active') {
      req.flash('error', 'Kos tidak tersedia.');
      return res.redirect('back');
    }
    const rooms = parseInt(rooms_count) || 1;
    const durCount = parseInt(duration_count) || 1;
    if (rooms < 1 || durCount < 1) {
      req.flash('error', 'Jumlah kamar dan durasi harus minimal 1.');
      return res.redirect('back');
    }
    if (rooms > kos.rooms_available) {
      req.flash('error', 'Jumlah kamar melebihi ketersediaan.');
      return res.redirect('back');
    }
    if (!start_date) {
      req.flash('error', 'Tanggal mulai wajib diisi.');
      return res.redirect('back');
    }
    let end_date;
    if (duration_type === 'tahun') {
      end_date = addYears(start_date, durCount);
    } else {
      end_date = addMonths(start_date, durCount);
    }
    const booked = await Booking.getBookedRoomsInRange(kos_id, start_date, end_date);
    if (booked + rooms > kos.rooms_available) {
      req.flash('error', `Kamar tidak cukup. Sudah dibooking/ditahan: ${booked} dari ${kos.rooms_available}.`);
      return res.redirect('back');
    }
    const pricePerMonth = parseInt(kos.price_monthly) || 0;
    const totalMonths = duration_type === 'tahun' ? durCount * 12 : durCount;
    const total_price = pricePerMonth * rooms * totalMonths;
    const dp_amount = Math.round(total_price * DP_PERCENT);
    req.session.bookingApply = {
      kos_id: parseInt(kos_id),
      rooms_count: rooms,
      duration_type: duration_type === 'tahun' ? 'tahun' : 'bulan',
      duration_count: durCount,
      start_date,
      end_date,
      total_price,
      dp_amount
    };
    res.redirect('/booking/apply/details');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memproses pengajuan.');
    res.redirect('back');
  }
});

// GET step 2
router.get('/apply/details', isAuthenticated, async (req, res) => {
  try {
    const apply = req.session.bookingApply;
    if (!apply) {
      req.flash('error', 'Silakan isi data pengajuan terlebih dahulu.');
      return res.redirect('/kos');
    }
    const kos = await Kos.findById(apply.kos_id);
    if (!kos) {
      req.flash('error', 'Kos tidak ditemukan.');
      return res.redirect('/kos');
    }
    res.render('booking/apply-details', {
      title: 'Lengkapi Data Pengajuan Sewa',
      kos,
      apply,
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat halaman.');
    res.redirect('/kos');
  }
});

// POST step 2 submit
router.post('/apply/submit', isAuthenticated, uploadKtp.single('ktp_image'), async (req, res) => {
  try {
    const apply = req.session.bookingApply;
    if (!apply) {
      req.flash('error', 'Sesi pengajuan berakhir. Silakan isi ulang.');
      return res.redirect('/kos');
    }
    if (!req.file) {
      req.flash('error', 'Foto KTP wajib diunggah.');
      return res.redirect('/booking/apply/details');
    }
    const { guest_name, guest_contact, notes } = req.body;
    await Booking.create({
      kos_id: apply.kos_id,
      user_id: req.session.user.id,
      guest_name: guest_name || req.session.user.name,
      guest_contact: guest_contact || req.session.user.phone || '',
      rooms_count: apply.rooms_count,
      duration_type: apply.duration_type,
      duration_count: apply.duration_count,
      start_date: apply.start_date,
      end_date: apply.end_date,
      total_price: apply.total_price,
      dp_amount: apply.dp_amount,
      notes: notes || null,
      ktp_image: req.file.filename
    });
    delete req.session.bookingApply;
    req.flash('success', 'Pengajuan sewa berhasil dikirim. Menunggu verifikasi pemilik (maks. 3x24 jam). Setelah disetujui, kamu akan diminta upload bukti DP.');
    res.redirect('/booking/my');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal mengirim pengajuan.');
    res.redirect('/booking/apply/details');
  }
});

// GET /booking/my - booking milik user
router.get('/my', isAuthenticated, async (req, res) => {
  try {
    const db = require('../config/database');
    const [rows] = await db.query(
      `SELECT b.id, b.kos_id, b.rooms_count, b.duration_type, b.duration_count,
              DATE_FORMAT(b.start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(b.end_date, '%Y-%m-%d') AS end_date,
              b.total_price, b.dp_amount, b.payment_proof, b.ktp_image, b.status, b.dp_confirmed, b.created_at, b.updated_at,
              k.name AS kos_name, k.city,
              k.payment_bank, k.payment_account_no, k.payment_account_name, k.payment_note
       FROM bookings b JOIN kos k ON b.kos_id = k.id
       WHERE b.user_id = ? ORDER BY b.created_at DESC`,
      [req.session.user.id]
    );
    res.render('booking/my', { title: 'Booking Saya', bookings: rows });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat booking.');
    res.redirect('/');
  }
});

// GET /booking/owner - booking untuk kos milik pemilik
router.get('/owner', isPemilik, async (req, res) => {
  try {
    const bookings = await Booking.getByOwnerUserId(req.session.user.id);
    res.render('booking/owner', { title: 'Booking Kos Saya', bookings });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat booking.');
    res.redirect('/');
  }
});

// POST /booking/:id/payment-proof (user upload bukti DP saat waiting_payment)
router.post('/:id/payment-proof', isAuthenticated, uploadProof.single('payment_proof'), async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking || booking.user_id !== req.session.user.id) {
      req.flash('error', 'Booking tidak ditemukan.');
      return res.redirect('/booking/my');
    }
    if (booking.status !== 'waiting_payment') {
      req.flash('error', 'Bukti DP hanya bisa diunggah saat status menunggu pembayaran.');
      return res.redirect('/booking/my');
    }
    if (!req.file) {
      req.flash('error', 'File bukti transfer wajib diunggah.');
      return res.redirect('/booking/my');
    }
    // hapus bukti lama jika ada
    if (booking.payment_proof) {
      const oldProof = path.join(__dirname, '..', 'public', 'uploads', 'booking', booking.payment_proof);
      if (fs.existsSync(oldProof)) {
        try { fs.unlinkSync(oldProof); } catch (e) { /* ignore */ }
      }
    }
    await require('../config/database').query(
      'UPDATE bookings SET payment_proof = ?, status = ?, dp_confirmed = 0, notes = ? WHERE id = ?',
      [req.file.filename, 'pending_confirmation', booking.notes || null, req.params.id]
    );
    req.flash('success', 'Bukti DP berhasil diunggah. Menunggu konfirmasi pemilik.');
    res.redirect('/booking/my');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal mengunggah bukti DP.');
    res.redirect('/booking/my');
  }
});

// POST /booking/owner/:id/status (legacy/simple actions by status)
router.post('/owner/:id/status', isPemilik, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      req.flash('error', 'Booking tidak ditemukan.');
      return res.redirect('/booking/owner');
    }
    const kos = await Kos.findById(booking.kos_id);
    const isAdmin = req.session.user.role === 'admin';
    if (!isAdmin && (!kos || kos.user_id !== req.session.user.id)) {
      req.flash('error', 'Akses ditolak.');
      return res.redirect('/booking/owner');
    }
    const { action } = req.body;
    const note = (req.body.note || '').trim();
    if (booking.status === 'pending_verification') {
      if (action === 'approve_verify') {
        await Booking.updateStatus(req.params.id, 'waiting_payment', booking.notes || null);
        req.flash('success', 'Verifikasi disetujui. Pemohon diminta melakukan pembayaran/upload bukti DP.');
      } else if (action === 'reject') {
        if (!note) {
          req.flash('error', 'Alasan penolakan wajib diisi.');
          return res.redirect('/booking/owner');
        }
        await Booking.updateStatus(req.params.id, 'rejected', note);
        req.flash('success', 'Pengajuan ditolak (alasan tercatat).');
      } else {
        req.flash('error', 'Aksi tidak valid.');
      }
    } else if (booking.status === 'pending_confirmation') {
      if (action === 'approve_payment') {
        if (!booking.payment_proof) {
          req.flash('error', 'Tidak bisa konfirmasi: bukti DP belum ada.');
          return res.redirect('/booking/owner');
        }
        await Booking.updateStatus(req.params.id, 'approved', note || booking.notes || null);
        const updated = await Kos.findById(booking.kos_id);
        req.flash('success', `DP dikonfirmasi. Booking disetujui. Sisa kamar: ${updated ? updated.rooms_available : '-'}.`);
      } else if (action === 'reject_payment' || action === 'reject') {
        if (!note) {
          req.flash('error', 'Alasan penolakan wajib diisi.');
          return res.redirect('/booking/owner');
        }
        await Booking.updateStatus(req.params.id, 'rejected', note);
        req.flash('success', 'Bukti ditolak (alasan tercatat).');
      } else {
        req.flash('error', 'Aksi tidak valid.');
      }
    } else if (booking.status === 'approved') {
      if (action === 'cancel') {
        if (!note) {
          req.flash('error', 'Alasan pembatalan wajib diisi.');
          return res.redirect('/booking/owner');
        }
        await Booking.updateStatus(req.params.id, 'cancelled', note);
        req.flash('success', 'Booking dibatalkan (alasan tercatat).');
      } else {
        req.flash('error', 'Aksi tidak valid.');
      }
    } else {
      req.flash('error', 'Tidak ada aksi untuk status saat ini.');
    }
    res.redirect('/booking/owner');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal update status.');
    res.redirect('/booking/owner');
  }
});

module.exports = router;
