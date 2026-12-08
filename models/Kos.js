const db = require('../config/database');

class Kos {
  // Ambil semua kos aktif
  static async getAll(filters = {}) {
    let query = `
      SELECT k.*, u.name as owner_name, u.phone as owner_phone,
        COALESCE(AVG(r.rating), 0) as avg_rating,
        COUNT(DISTINCT r.id) as total_reviews
      FROM kos k
      JOIN users u ON k.user_id = u.id
      LEFT JOIN reviews r ON k.id = r.kos_id
      WHERE k.status = 'active'
    `;
    const params = [];

    if (filters.city) {
      query += ' AND k.city LIKE ?';
      params.push(`%${filters.city}%`);
    }
    if (filters.type) {
      query += ' AND k.type = ?';
      params.push(filters.type);
    }
    if (filters.price_min) {
      query += ' AND k.price_monthly >= ?';
      params.push(parseInt(filters.price_min));
    }
    if (filters.price_max) {
      query += ' AND k.price_monthly <= ?';
      params.push(parseInt(filters.price_max));
    }
    if (filters.search) {
      query += ' AND (k.name LIKE ? OR k.address LIKE ? OR k.city LIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    query += ' GROUP BY k.id';

    if (filters.sort === 'price_asc') {
      query += ' ORDER BY k.price_monthly ASC';
    } else if (filters.sort === 'price_desc') {
      query += ' ORDER BY k.price_monthly DESC';
    } else if (filters.sort === 'rating') {
      query += ' ORDER BY avg_rating DESC';
    } else {
      query += ' ORDER BY k.created_at DESC';
    }

    const [rows] = await db.query(query, params);
    return rows.map(row => ({
      ...row,
      facilities: typeof row.facilities === 'string' ? JSON.parse(row.facilities) : (row.facilities || []),
      images: typeof row.images === 'string' ? JSON.parse(row.images) : (row.images || []),
      avg_rating: parseFloat(row.avg_rating).toFixed(1)
    }));
  }

  static async getLatest(limit = 6) {
    const [rows] = await db.query(`
      SELECT k.*, u.name as owner_name,
        COALESCE(AVG(r.rating), 0) as avg_rating,
        COUNT(DISTINCT r.id) as total_reviews
      FROM kos k
      JOIN users u ON k.user_id = u.id
      LEFT JOIN reviews r ON k.id = r.kos_id
      WHERE k.status = 'active'
      GROUP BY k.id
      ORDER BY k.created_at DESC
      LIMIT ?
    `, [limit]);
    return rows.map(row => ({
      ...row,
      facilities: typeof row.facilities === 'string' ? JSON.parse(row.facilities) : (row.facilities || []),
      images: typeof row.images === 'string' ? JSON.parse(row.images) : (row.images || []),
      avg_rating: parseFloat(row.avg_rating).toFixed(1)
    }));
  }

  static async findById(id) {
    const [rows] = await db.query(`
      SELECT k.*, u.name as owner_name, u.phone as owner_phone, u.email as owner_email,
        COALESCE(AVG(r.rating), 0) as avg_rating,
        COUNT(DISTINCT r.id) as total_reviews,
        (SELECT COALESCE(SUM(b.rooms_count), 0) FROM bookings b
          WHERE b.kos_id = k.id AND b.status = 'approved') as booked_rooms
      FROM kos k
      JOIN users u ON k.user_id = u.id
      LEFT JOIN reviews r ON k.id = r.kos_id
      WHERE k.id = ?
      GROUP BY k.id
    `, [id]);

    if (!rows[0]) return null;

    return {
      ...rows[0],
      facilities: typeof rows[0].facilities === 'string' ? JSON.parse(rows[0].facilities) : (rows[0].facilities || []),
      images: typeof rows[0].images === 'string' ? JSON.parse(rows[0].images) : (rows[0].images || []),
      avg_rating: parseFloat(rows[0].avg_rating).toFixed(1)
    };
  }

  static async create(data) {
    const [result] = await db.query(
      `INSERT INTO kos (user_id, name, description, address, city, price_monthly, type, rooms_available, facilities, rules, images, latitude, longitude, gmaps_link, payment_bank, payment_account_no, payment_account_name, payment_note, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.user_id, data.name, data.description, data.address, data.city,
        data.price_monthly, data.type, data.rooms_available || 0,
        JSON.stringify(data.facilities || []), data.rules || '',
        JSON.stringify(data.images || []),
        data.latitude || null, data.longitude || null,
        data.gmaps_link || null,
        data.payment_bank || null, data.payment_account_no || null, data.payment_account_name || null, data.payment_note || null,
        data.status || 'active'
      ]
    );
    return result.insertId;
  }

  static async update(id, data) {
    const fields = [];
    const values = [];

    if (data.name) { fields.push('name = ?'); values.push(data.name); }
    if (data.description !== undefined) { fields.push('description = ?'); values.push(data.description); }
    if (data.address) { fields.push('address = ?'); values.push(data.address); }
    if (data.city) { fields.push('city = ?'); values.push(data.city); }
    if (data.price_monthly) { fields.push('price_monthly = ?'); values.push(data.price_monthly); }
    if (data.type) { fields.push('type = ?'); values.push(data.type); }
    if (data.rooms_available !== undefined) { fields.push('rooms_available = ?'); values.push(data.rooms_available); }
    if (data.facilities) { fields.push('facilities = ?'); values.push(JSON.stringify(data.facilities)); }
    if (data.rules !== undefined) { fields.push('rules = ?'); values.push(data.rules); }
    if (data.images) { fields.push('images = ?'); values.push(JSON.stringify(data.images)); }
    if (data.latitude !== undefined) { fields.push('latitude = ?'); values.push(data.latitude || null); }
    if (data.longitude !== undefined) { fields.push('longitude = ?'); values.push(data.longitude || null); }
    if (data.gmaps_link !== undefined) { fields.push('gmaps_link = ?'); values.push(data.gmaps_link || null); }
    if (data.payment_bank !== undefined) { fields.push('payment_bank = ?'); values.push(data.payment_bank || null); }
    if (data.payment_account_no !== undefined) { fields.push('payment_account_no = ?'); values.push(data.payment_account_no || null); }
    if (data.payment_account_name !== undefined) { fields.push('payment_account_name = ?'); values.push(data.payment_account_name || null); }
    if (data.payment_note !== undefined) { fields.push('payment_note = ?'); values.push(data.payment_note || null); }
    if (data.status) { fields.push('status = ?'); values.push(data.status); }

    if (fields.length === 0) return false;

    values.push(id);
    await db.query(`UPDATE kos SET ${fields.join(', ')} WHERE id = ?`, values);
    return true;
  }

  static async delete(id) {
    await db.query('DELETE FROM kos WHERE id = ?', [id]);
  }

  static async getByUserId(userId) {
    const [rows] = await db.query(`
      SELECT k.*,
        COALESCE(AVG(r.rating), 0) as avg_rating,
        COUNT(DISTINCT r.id) as total_reviews
      FROM kos k
      LEFT JOIN reviews r ON k.id = r.kos_id
      WHERE k.user_id = ?
      GROUP BY k.id
      ORDER BY k.created_at DESC
    `, [userId]);
    return rows.map(row => ({
      ...row,
      facilities: typeof row.facilities === 'string' ? JSON.parse(row.facilities) : (row.facilities || []),
      images: typeof row.images === 'string' ? JSON.parse(row.images) : (row.images || []),
      avg_rating: parseFloat(row.avg_rating).toFixed(1)
    }));
  }

  static async getStats() {
    const [kosCount] = await db.query('SELECT COUNT(*) as total FROM kos WHERE status = "active"');
    const [userCount] = await db.query('SELECT COUNT(*) as total FROM users');
    const [reviewCount] = await db.query('SELECT COUNT(*) as total FROM reviews');
    return {
      totalKos: kosCount[0].total,
      totalUsers: userCount[0].total,
      totalReviews: reviewCount[0].total
    };
  }

  static async getAllAdmin() {
    const [rows] = await db.query(`
      SELECT k.*, u.name as owner_name,
        COALESCE(AVG(r.rating), 0) as avg_rating,
        COUNT(DISTINCT r.id) as total_reviews
      FROM kos k
      JOIN users u ON k.user_id = u.id
      LEFT JOIN reviews r ON k.id = r.kos_id
      GROUP BY k.id
      ORDER BY k.created_at DESC
    `);
    return rows.map(row => ({
      ...row,
      facilities: typeof row.facilities === 'string' ? JSON.parse(row.facilities) : (row.facilities || []),
      images: typeof row.images === 'string' ? JSON.parse(row.images) : (row.images || []),
      avg_rating: parseFloat(row.avg_rating).toFixed(1)
    }));
  }

  static async getCities() {
    const [rows] = await db.query('SELECT DISTINCT city FROM kos WHERE status = "active" ORDER BY city');
    return rows.map(r => r.city);
  }
}

module.exports = Kos;