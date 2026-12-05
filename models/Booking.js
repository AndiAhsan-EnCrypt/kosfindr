const db = require('../config/database');

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

const Booking = {
  async create(data) {
    const [result] = await db.query(
      `INSERT INTO bookings (kos_id, user_id, guest_name, guest_contact, rooms_count, duration_type, duration_count, start_date, end_date, total_price, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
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
        data.notes || null
      ]
    );
    return result.insertId;
  },

  async getBookedRoomsInRange(kosId, startDate, endDate) {
    // Count rooms from bookings that overlap and are approved (or pending? better count approved + pending to be safe)
    const [rows] = await db.query(
      `SELECT COALESCE(SUM(rooms_count), 0) AS booked
       FROM bookings
       WHERE kos_id = ?
         AND status IN ('pending', 'approved')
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
      `SELECT b.*, k.name AS kos_name, k.address, k.city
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
              b.total_price, b.status, b.notes, b.created_at,
              k.name AS kos_name, k.user_id AS owner_id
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
    await db.query('UPDATE bookings SET status = ? WHERE id = ?', [status, id]);
  },

  addMonths
};

module.exports = Booking;
