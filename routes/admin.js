const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Kos = require('../models/Kos');
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const { isAdmin } = require('../middleware/auth');

// GET /admin - Dashboard
router.get('/', isAdmin, async (req, res) => {
  try {
    const users = await User.getAll();
    const kosList = await Kos.getAllAdmin();
    const reviews = await Review.getAll();
    const stats = await Kos.getStats();

    res.render('admin/dashboard', {
      title: 'Admin Dashboard',
      users,
      kosList,
      reviews,
      stats
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat dashboard.');
    res.redirect('/');
  }
});

// DELETE /admin/users/:id - Hapus user
router.delete('/users/:id', isAdmin, async (req, res) => {
  try {
    if (parseInt(req.params.id) === req.session.user.id) {
      req.flash('error', 'Tidak bisa menghapus akun sendiri.');
      return res.redirect('/admin');
    }
    await User.delete(req.params.id);
    req.flash('success', 'User berhasil dihapus.');
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal menghapus user.');
    res.redirect('/admin');
  }
});

// PUT /admin/kos/:id/status - Update status kos
router.put('/kos/:id/status', isAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    await Kos.update(req.params.id, { status });
    req.flash('success', 'Status kos berhasil diperbarui.');
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memperbarui status kos.');
    res.redirect('/admin');
  }
});

// DELETE /admin/kos/:id - Hapus kos
router.delete('/kos/:id', isAdmin, async (req, res) => {
  try {
    await Kos.delete(req.params.id);
    req.flash('success', 'Kos berhasil dihapus.');
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal menghapus kos.');
    res.redirect('/admin');
  }
});

// DELETE /admin/reviews/:id - Hapus review
router.delete('/reviews/:id', isAdmin, async (req, res) => {
  try {
    await Review.delete(req.params.id);
    req.flash('success', 'Review berhasil dihapus.');
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal menghapus review.');
    res.redirect('/admin');
  }
});

// GET /admin/bookings
router.get('/bookings', isAdmin, async (req, res) => {
  try {
    const bookings = await Booking.getAll();
    res.render('admin/bookings', { title: 'Kelola Booking', bookings });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat booking.');
    res.redirect('/admin');
  }
});

// GET /admin/bookings/:id/edit
router.get('/bookings/:id/edit', isAdmin, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      req.flash('error', 'Booking tidak ditemukan.');
      return res.redirect('/admin/bookings');
    }
    res.render('admin/booking-edit', { title: 'Edit Booking', booking });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memuat booking.');
    res.redirect('/admin/bookings');
  }
});

// PUT /admin/bookings/:id
router.put('/bookings/:id', isAdmin, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      req.flash('error', 'Booking tidak ditemukan.');
      return res.redirect('/admin/bookings');
    }
    const { guest_name, guest_contact, notes, dp_amount, dp_confirmed, status } = req.body;
    await Booking.update(req.params.id, {
      guest_name,
      guest_contact,
      notes,
      dp_amount,
      dp_confirmed: dp_confirmed === '1' || dp_confirmed === 'on',
      status
    });
    req.flash('success', 'Booking berhasil diperbarui.');
    res.redirect('/admin/bookings');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal memperbarui booking.');
    res.redirect('/admin/bookings');
  }
});

// POST /admin/bookings/:id/status
router.post('/bookings/:id/status', isAdmin, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      req.flash('error', 'Booking tidak ditemukan.');
      return res.redirect('/admin/bookings');
    }
    const { action, status } = req.body;
    const note = (req.body.note || '').trim();

    // Backward-compatible: direct status field
    if (status) {
      if (!['approved', 'rejected', 'cancelled'].includes(status)) {
        req.flash('error', 'Status tidak valid.');
        return res.redirect('/admin/bookings');
      }
      if ((status === 'rejected' || status === 'cancelled') && !note) {
        req.flash('error', 'Alasan/ catatan wajib diisi saat menolak atau membatalkan booking.');
        return res.redirect('/admin/bookings');
      }
      await Booking.updateStatus(req.params.id, status, note || booking.notes || null);
      if (status === 'approved') {
        const updated = await Kos.findById(booking.kos_id);
        req.flash('success', `Booking disetujui. Sisa kamar ${updated ? updated.name : 'kos'}: ${updated ? updated.rooms_available : '-'}.`);
      } else {
        req.flash('success', 'Status booking diperbarui (alasan tercatat).');
      }
      return res.redirect('/admin/bookings');
    }

    if (booking.status === 'pending_verification') {
      if (action === 'approve_verify') {
        await Booking.updateStatus(req.params.id, 'waiting_payment', booking.notes || null);
        req.flash('success', 'Verifikasi disetujui. Pemohon diminta upload bukti DP.');
      } else if (action === 'reject') {
        if (!note) {
          req.flash('error', 'Alasan penolakan wajib diisi.');
          return res.redirect('/admin/bookings');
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
          return res.redirect('/admin/bookings');
        }
        await Booking.updateStatus(req.params.id, 'approved', note || booking.notes || null);
        const updated = await Kos.findById(booking.kos_id);
        req.flash('success', `DP dikonfirmasi. Booking disetujui. Sisa kamar: ${updated ? updated.rooms_available : '-'}.`);
      } else if (action === 'reject_payment' || action === 'reject') {
        if (!note) {
          req.flash('error', 'Alasan penolakan wajib diisi.');
          return res.redirect('/admin/bookings');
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
          return res.redirect('/admin/bookings');
        }
        await Booking.updateStatus(req.params.id, 'cancelled', note);
        req.flash('success', 'Booking dibatalkan (alasan tercatat).');
      } else {
        req.flash('error', 'Aksi tidak valid.');
      }
    } else if (booking.status === 'waiting_payment') {
      req.flash('error', 'Menunggu pemohon upload bukti DP.');
    } else {
      req.flash('error', 'Tidak ada aksi untuk status saat ini.');
    }
    res.redirect('/admin/bookings');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal update status.');
    res.redirect('/admin/bookings');
  }
});

// DELETE /admin/bookings/:id
router.delete('/bookings/:id', isAdmin, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    await Booking.delete(req.params.id);
    if (booking && booking.status === 'approved') {
      const updated = await Kos.findById(booking.kos_id);
      req.flash('success', `Booking dihapus. Kamar dikembalikan. Sisa kamar ${updated ? updated.name : 'kos'}: ${updated ? updated.rooms_available : '-'}.`);
    } else {
      req.flash('success', 'Booking berhasil dihapus.');
    }
    res.redirect('/admin/bookings');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Gagal menghapus booking.');
    res.redirect('/admin/bookings');
  }
});

module.exports = router;
