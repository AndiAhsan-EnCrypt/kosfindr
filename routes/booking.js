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

// POST /booking
router.post('/', isAuthenticated, uploadProof.single('payment_proof'), async (req, res) => {
  try {
    const { kos_id, guest_name, guest_contact, rooms_count, duration_type, duration_count, start_date, notes } = req.body;
    const kos = await Kos.findById(kos_id);
    if (!kos || kos.status !== 'active') {
      req.flash('error', 'Kos tidak tersedia.');
      return res.redirect('back');
    }
    if (!req.file) {
      req.flash('error', 'Bukti transfer DP wajib diunggah.');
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
    await Booking.create({
      kos_id: parseInt(kos_id),
      user_id: req.session.user.id,
      guest_name: guest_name || req.session.user.name,
      guest_contact: guest_contact || req.session.user.phone || '',
      rooms_count: rooms,
      duration_type: duration_type === 'tahun' ? 'tahun' : 'bulan',
      duration_count: durCount,
      start_date,
      end_date,
      total_price,
      dp_amount,
      payment_proof: req.file ? req.file.filename : null,
      notes: notes || null
    });
    const dpText = `Rp ${Number(dp_amount).toLocaleString('id-ID')}`;
    let payText = '';
    if (kos.payment_bank || kos.payment_account_no || kos.payment_account_name) {
      payText = ` Transfer ke: ${kos.payment_bank || '-'} ${kos.payment_account_no || ''} a/n ${kos.payment_account_name || '-'}.`;
      if (kos.payment_note) payText += ` Catatan: ${kos.payment_note}.`;
    } else {
      payText = ' Hubungi pemilik untuk instruksi transfer DP.';
    }
    req.flash('success', `Pengajuan sewa berhasil. DP ${Math.round(DP_PERCENT * 100)}% (${dpText}) sudah diunggah, menunggu konfirmasi pemilik.${payText}`);
    res.redirect('/booking/my');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal mengajukan booking.');
    res.redirect('back');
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
              b.total_price, b.dp_amount, b.payment_proof, b.status, b.dp_confirmed, b.created_at, b.updated_at,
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

// POST /booking/owner/:id/status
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
    const { status } = req.body;
    if (!['approved', 'rejected', 'cancelled'].includes(status)) {
      req.flash('error', 'Status tidak valid.');
      return res.redirect('/booking/owner');
    }
    const note = (req.body.note || '').trim();
    if ((status === 'rejected' || status === 'cancelled') && !note) {
      req.flash('error', 'Alasan/ catatan wajib diisi saat menolak atau membatalkan booking.');
      return res.redirect('/booking/owner');
    }
    await Booking.updateStatus(req.params.id, status, note || booking.notes || null);
    if (status === 'approved') {
      const updated = await Kos.findById(booking.kos_id);
      req.flash('success', `Booking disetujui. Sisa kamar ${updated ? updated.name : 'kos'}: ${updated ? updated.rooms_available : '-'}.`);
    } else {
      req.flash('success', 'Status booking diperbarui (alasan tercatat).');
    }
    res.redirect('/booking/owner');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal update status.');
    res.redirect('/booking/owner');
  }
});

module.exports = router;
