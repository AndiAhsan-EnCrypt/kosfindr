const db = require('../config/database');

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function formatLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addMonthsStr(dateStr, months) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setMonth(d.getMonth() + months);
  return formatLocalDate(d);
}

function addYearsStr(dateStr, years) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setFullYear(d.getFullYear() + years);
  return formatLocalDate(d);
}

const Booking = {
  async create(data) {
    const [result] = await db.query(
      `INSERT INTO bookings (kos_id, user_id, guest_name, guest_contact, rooms_count, duration_type, duration_count, start_date, end_date, total_price, dp_amount, payment_proof, status, notes, ktp_image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', ?, ?)`,
      [
        data.kos_id,
        data.user_id || null,
        data.guest_name,
        data.guest_contact,
        data.rooms_count,
        data.duration_type,
        data.duration_count,
        data.start_date,
        data.end_date,
        data.total_price,
        data.dp_amount || 0,
        null,
        data.notes || null,
        data.ktp_image || null
      ]
    );
    return result.insertId;
  },

  async getBookedRoomsInRange(kosId, startDate, endDate) {
    // Menahan slot: status sebelum approved (belum mengurangi stok kos).
    const [rows] = await db.query(
      `SELECT COALESCE(SUM(rooms_count), 0) AS booked
       FROM bookings
       WHERE kos_id = ?
         AND status IN ('pending_verification','waiting_payment','pending_confirmation')
         AND NOT (end_date < ? OR start_date > ?)`,
      [kosId, startDate, endDate]
    );
    return parseInt(rows[0].booked) || 0;
  },

  async getByKosId(kosId) {
    const [rows] = await db.query(
      `SELECT b.id, b.kos_id, b.user_id, b.guest_name, b.guest_contact, b.rooms_count,
              b.duration_type, b.duration_count,
              DATE_FORMAT(b.start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(b.end_date, '%Y-%m-%d') AS end_date,
              b.total_price, b.status, b.notes, b.created_at,
              u.name AS user_name
       FROM bookings b
       LEFT JOIN users u ON b.user_id = u.id
       WHERE b.kos_id = ?
       ORDER BY b.created_at DESC`,
      [kosId]
    );
    return rows;
  },

  async getByOwnerUserId(userId) {
    const [rows] = await db.query(
      `SELECT b.*, k.name AS kos_name, k.address, k.city, k.rooms_available AS kos_rooms_available,
              k.payment_bank, k.payment_account_no, k.payment_account_name, k.payment_note
       FROM bookings b
       JOIN kos k ON b.kos_id = k.id
       WHERE k.user_id = ?
       ORDER BY b.created_at DESC`,
      [userId]
    );
    return rows;
  },

  async getAll() {
    const [rows] = await db.query(
      `SELECT b.id, b.kos_id, b.user_id, b.guest_name, b.guest_contact, b.rooms_count,
              b.duration_type, b.duration_count,
              DATE_FORMAT(b.start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(b.end_date, '%Y-%m-%d') AS end_date,
              b.total_price, b.dp_amount, b.payment_proof, b.dp_confirmed, b.status, b.notes, b.ktp_image, b.created_at, b.updated_at,
              k.name AS kos_name, k.user_id AS owner_id, k.rooms_available AS kos_rooms_available,
              k.payment_bank, k.payment_account_no, k.payment_account_name, k.payment_note
       FROM bookings b
       JOIN kos k ON b.kos_id = k.id
       ORDER BY b.created_at DESC`
    );
    return rows;
  },

  async findById(id) {
    const [rows] = await db.query('SELECT * FROM bookings WHERE id = ?', [id]);
    return rows[0] || null;
  },

  async updateStatus(id, status, notes) {
    const booking = await this.findById(id);
    if (!booking) return false;

    const wasApproved = booking.status === 'approved';
    const dpConfirmed = status === 'approved' ? 1 : 0;
    const notesVal = notes !== undefined ? notes : booking.notes;

    await db.query(
      'UPDATE bookings SET status = ?, dp_confirmed = ?, notes = ? WHERE id = ?',
      [status, dpConfirmed, notesVal, id]
    );

    if (status === 'approved' && !wasApproved) {
      await db.query(
        'UPDATE kos SET rooms_available = GREATEST(rooms_available - ?, 0) WHERE id = ?',
        [booking.rooms_count, booking.kos_id]
      );
    } else if (wasApproved && status !== 'approved') {
      await db.query(
        'UPDATE kos SET rooms_available = rooms_available + ? WHERE id = ?',
        [booking.rooms_count, booking.kos_id]
      );
    }
    return true;
  },

  async update(id, data) {
    const booking = await this.findById(id);
    if (!booking) return false;

    const prevStatus = booking.status;
    const nextStatus = data.status || booking.status;

    // Jika status berubah
    if (nextStatus !== prevStatus) {
      await this.updateStatus(id, nextStatus, data.notes !== undefined ? data.notes : booking.notes);
    } else if (data.notes !== undefined) {
      await db.query('UPDATE bookings SET notes = ? WHERE id = ?', [data.notes, id]);
    }

    // Update data lain (tanpa mengubah kamar/status lagi)
    await db.query(
      `UPDATE bookings
       SET guest_name = ?, guest_contact = ?, dp_amount = ?, dp_confirmed = ?
       WHERE id = ?`,
      [
        data.guest_name || booking.guest_name,
        data.guest_contact || booking.guest_contact,
        (data.dp_amount !== undefined && data.dp_amount !== null && data.dp_amount !== '') ? Number(data.dp_amount) : booking.dp_amount,
        (data.dp_confirmed !== undefined) ? (data.dp_confirmed ? 1 : 0) : booking.dp_confirmed,
        id
      ]
    );
    return true;
  },

  async delete(id) {
    const booking = await this.findById(id);
    if (!booking) return false;
    // Kalau approved, kembalikan kamar
    if (booking.status === 'approved') {
      await db.query(
        'UPDATE kos SET rooms_available = rooms_available + ? WHERE id = ?',
        [booking.rooms_count, booking.kos_id]
      );
    }
    // hapus file terkait jika ada
    try {
      const fs = require('fs');
      const path = require('path');
      if (booking.payment_proof) {
        const p = path.join(__dirname, '..', 'public', 'uploads', 'booking', booking.payment_proof);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      if (booking.ktp_image) {
        const p2 = path.join(__dirname, '..', 'public', 'uploads', 'ktp', booking.ktp_image);
        if (fs.existsSync(p2)) fs.unlinkSync(p2);
      }
    } catch (e) {
      // ignore file cleanup errors
    }
    await db.query('DELETE FROM bookings WHERE id = ?', [id]);
    return true;
  },

  addMonths,
  addMonthsStr,
  addYearsStr
};

module.exports = Booking;
