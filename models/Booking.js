const db = require('../config/database');

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

const Booking = {
  async create(data) {
    const [result] = await db.query(
      `INSERT INTO bookings (kos_id, user_id, guest_name, guest_contact, rooms_count, duration_type, duration_count, start_date, end_date, total_price, dp_amount, payment_proof, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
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
        data.payment_proof || null,
        data.notes || null
      ]
    );
    return result.insertId;
  },

  async getBookedRoomsInRange(kosId, startDate, endDate) {
    // Hanya booking pending yang belum mengurangi rooms_available.
    // Booking approved sudah dikurangi dari rooms_available saat disetujui.
    const [rows] = await db.query(
      `SELECT COALESCE(SUM(rooms_count), 0) AS booked
       FROM bookings
       WHERE kos_id = ?
         AND status = 'pending'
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
      `SELECT b.*, k.name AS kos_name, k.address, k.city, k.rooms_available AS kos_rooms_available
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
              b.total_price, b.dp_amount, b.payment_proof, b.dp_confirmed, b.status, b.notes, b.created_at,
              k.name AS kos_name, k.user_id AS owner_id, k.rooms_available AS kos_rooms_available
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

  async updateStatus(id, status) {
    const booking = await this.findById(id);
    if (!booking) return false;

    const wasApproved = booking.status === 'approved';
    const dpConfirmed = status === 'approved' ? 1 : 0;

    await db.query(
      'UPDATE bookings SET status = ?, dp_confirmed = ? WHERE id = ?',
      [status, dpConfirmed, id]
    );

    // Kamar berkurang saat DP dikonfirmasi / disetujui.
    if (status === 'approved' && !wasApproved) {
      await db.query(
        'UPDATE kos SET rooms_available = GREATEST(rooms_available - ?, 0) WHERE id = ?',
        [booking.rooms_count, booking.kos_id]
      );
    } else if (wasApproved && status !== 'approved') {
      // Batal/tolak setelah disetujui -> kamar dikembalikan.
      await db.query(
        'UPDATE kos SET rooms_available = rooms_available + ? WHERE id = ?',
        [booking.rooms_count, booking.kos_id]
      );
    }
    return true;
  },

  addMonths
};

module.exports = Booking;
