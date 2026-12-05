const express = require('express');
const router = express.Router();
const Booking = require('../models/Booking');
const Kos = require('../models/Kos');
const { isAuthenticated } = require('../middleware/auth');

function addMonths(dateStr, months) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function addYears(dateStr, years) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}

// POST /booking
router.post('/', isAuthenticated, async (req, res) => {
  try {
    const { kos_id, guest_name, guest_contact, rooms_count, duration_type, duration_count, start_date, notes } = req.body;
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
      notes: notes || null
    });
    req.flash('success', 'Booking berhasil diajukan. Menunggu konfirmasi pemilik.');
    res.redirect('/kos/' + kos_id);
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
      `SELECT b.*, k.name AS kos_name, k.city FROM bookings b JOIN kos k ON b.kos_id = k.id WHERE b.user_id = ? ORDER BY b.created_at DESC`,
      [req.session.user.id]
    );
    res.render('booking/my', { title: 'Booking Saya', bookings: rows });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat booking.');
    res.redirect('/');
  }
});

module.exports = router;
