const db = require('../config/database');
const bcrypt = require('bcryptjs');

class User {
  // Cari user berdasarkan email
  static async findByEmail(email) {
    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    return rows[0];
  }

  // Cari user berdasarkan ID
  static async findById(id) {
    const [rows] = await db.query('SELECT id, name, email, phone, role, avatar, email_verified, provider, created_at FROM users WHERE id = ?', [id]);
    return rows[0];
  }

  // Cari user berdasarkan google id
  static async findByGoogleId(googleId) {
    const [rows] = await db.query('SELECT * FROM users WHERE google_id = ?', [googleId]);
    return rows[0];
  }

  // Cari user berdasarkan token verifikasi email
  static async findByVerificationToken(token) {
    const [rows] = await db.query(
      'SELECT * FROM users WHERE verification_token = ? AND verification_expires > NOW()',
      [token]
    );
    return rows[0];
  }

  // Cari user berdasarkan email untuk verifikasi kode
  static async findByEmailForVerification(email) {
    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    return rows[0];
  }

  // Cari user berdasarkan token reset password
  static async findByResetToken(token) {
    const [rows] = await db.query(
      'SELECT * FROM users WHERE reset_token = ? AND reset_expires > NOW()',
      [token]
    );
    return rows[0];
  }

  // Buat user baru
  static async create(data) {
    const hashedPassword = await bcrypt.hash(data.password, 10);
    const [result] = await db.query(
      `INSERT INTO users (name, email, password, phone, role, email_verified, google_id, provider)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.name,
        data.email,
        hashedPassword,
        data.phone || null,
        data.role || 'mahasiswa',
        data.email_verified ? 1 : 0,
        data.google_id || null,
        data.provider || 'local'
      ]
    );
    return result.insertId;
  }

  // Verifikasi password
  static async verifyPassword(plainPassword, hashedPassword) {
    if (!hashedPassword) return false;
    return bcrypt.compare(plainPassword, hashedPassword);
  }

  // Tandai email terverifikasi
  static async setVerified(id) {
    await db.query(
      'UPDATE users SET email_verified = 1, verification_token = NULL, verification_expires = NULL, verification_code = NULL, verification_code_expires = NULL WHERE id = ?',
      [id]
    );
  }

  // Simpan token + kode verifikasi email
  static async setVerificationToken(id, token, expires, code, codeExpires) {
    await db.query(
      'UPDATE users SET verification_token = ?, verification_expires = ?, verification_code = ?, verification_code_expires = ?, email_verified = 0 WHERE id = ?',
      [token, expires, code || null, codeExpires || null, id]
    );
  }

  // Simpan token reset password
  static async setResetToken(id, token, expires) {
    await db.query(
      'UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?',
      [token, expires, id]
    );
  }

  // Update password + tandai email terverifikasi
  static async updatePassword(id, password) {
    const hashed = await bcrypt.hash(password, 10);
    await db.query(
      'UPDATE users SET password = ?, reset_token = NULL, reset_expires = NULL, email_verified = 1 WHERE id = ?',
      [hashed, id]
    );
  }

  // Hubungkan akun dengan Google (tidak langsung verifikasi; verifikasi dilakukan via email link dari aplikasi)
  static async linkGoogle(id, googleId) {
    await db.query(
      'UPDATE users SET google_id = ?, provider = COALESCE(provider, ?) WHERE id = ?',
      [googleId, 'google', id]
    );
  }

  // Update profil
  static async update(id, data) {
    const fields = [];
    const values = [];

    if (data.name) { fields.push('name = ?'); values.push(data.name); }
    if (data.email) { fields.push('email = ?'); values.push(data.email); }
    if (data.phone !== undefined) { fields.push('phone = ?'); values.push(data.phone); }
    if (data.avatar) { fields.push('avatar = ?'); values.push(data.avatar); }
    if (data.password) {
      const hashed = await bcrypt.hash(data.password, 10);
      fields.push('password = ?');
      values.push(hashed);
    }

    if (fields.length === 0) return false;

    values.push(id);
    await db.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
    return true;
  }

  // Ambil semua user (untuk admin)
  static async getAll() {
    const [rows] = await db.query(
      'SELECT id, name, email, phone, role, created_at FROM users ORDER BY created_at DESC'
    );
    return rows;
  }

  // Hapus user
  static async delete(id) {
    await db.query('DELETE FROM users WHERE id = ?', [id]);
  }

  // Hitung total user
  static async count() {
    const [rows] = await db.query('SELECT COUNT(*) as total FROM users');
    return rows[0].total;
  }
}

module.exports = User;
