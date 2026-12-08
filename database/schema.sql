-- ============================================
-- KosFindr - Database Schema
-- Sistem Pencarian Kos Kolaboratif
-- ============================================

CREATE DATABASE IF NOT EXISTS kos_finder;
USE kos_finder;

-- Tabel Users
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  role ENUM('mahasiswa', 'pemilik', 'admin') DEFAULT 'mahasiswa',
  avatar VARCHAR(255) DEFAULT 'default-avatar.png',
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  verification_token VARCHAR(255) DEFAULT NULL,
  verification_expires DATETIME DEFAULT NULL,
  reset_token VARCHAR(255) DEFAULT NULL,
  reset_expires DATETIME DEFAULT NULL,
  google_id VARCHAR(255) DEFAULT NULL,
  provider VARCHAR(20) DEFAULT 'local',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Tabel Kos
CREATE TABLE IF NOT EXISTS kos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  address VARCHAR(255) NOT NULL,
  city VARCHAR(100) NOT NULL,
  price_monthly INT NOT NULL,
  type ENUM('putra', 'putri', 'campur') DEFAULT 'campur',
  rooms_available INT DEFAULT 0,
  facilities JSON,
  rules TEXT,
  images JSON,
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  gmaps_link VARCHAR(500),
  status ENUM('active', 'inactive', 'pending') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Tabel Reviews
CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  kos_id INT NOT NULL,
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (kos_id) REFERENCES kos(id) ON DELETE CASCADE,
  UNIQUE KEY unique_review (user_id, kos_id)
);

-- Tabel Favorites
CREATE TABLE IF NOT EXISTS favorites (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  kos_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (kos_id) REFERENCES kos(id) ON DELETE CASCADE,
  UNIQUE KEY unique_favorite (user_id, kos_id)
);

-- Tabel Bookings (MVP)
CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kos_id INT NOT NULL,
  user_id INT DEFAULT NULL,
  guest_name VARCHAR(100) NOT NULL,
  guest_contact VARCHAR(50) NOT NULL,
  rooms_count INT NOT NULL DEFAULT 1,
  duration_type ENUM('bulan', 'tahun') NOT NULL DEFAULT 'bulan',
  duration_count INT NOT NULL DEFAULT 1,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_price INT NOT NULL DEFAULT 0,
  dp_amount INT NOT NULL DEFAULT 0,
  payment_proof VARCHAR(255) DEFAULT NULL,
  dp_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('pending_verification','waiting_payment','pending_confirmation','approved','rejected','cancelled') NOT NULL DEFAULT 'pending_verification',
  notes TEXT,
  ktp_image VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (kos_id) REFERENCES kos(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- ============================================
-- Seed Data
-- ============================================

-- Admin account (password: admin123)
INSERT INTO users (name, email, password, phone, role) VALUES
('Admin KosFindr', 'admin@kosfindr.com', '$2a$10$5N1Xr0tFmJI1WOakyJqGde5kxQRROmwdhoolUFCWbYz50r.XKizg2', '081234567890', 'admin');

-- Contoh Pemilik Kos (password: pemilik123)
INSERT INTO users (name, email, password, phone, role) VALUES
('Budi Santoso', 'budi@email.com', '$2a$10$8atMM3rN.JfcAjUYEzUdhuBuyspyV.OFjnYUxaZfvZbGRacQ2dGny', '081298765432', 'pemilik'),
('Ibu Sari', 'sari@email.com', '$2a$10$8atMM3rN.JfcAjUYEzUdhuBuyspyV.OFjnYUxaZfvZbGRacQ2dGny', '081355544433', 'pemilik');

-- Contoh Pencari (password: mhs123)
INSERT INTO users (name, email, password, phone, role) VALUES
('Andi Pratama', 'andi@email.com', '$2a$10$L/3WCBWUMbZ23HsfCoGYj.13UeGmH0U2/NbtLW8WQP5hdCUbhvYKO', '081200112233', 'mahasiswa'),
('Siti Rahma', 'siti@email.com', '$2a$10$L/3WCBWUMbZ23HsfCoGYj.13UeGmH0U2/NbtLW8WQP5hdCUbhvYKO', '081344556677', 'mahasiswa');

-- Akun seed dianggap sudah terverifikasi
UPDATE users SET email_verified = 1;

-- Data Kos (real, dari Google Maps)\n
DELETE FROM kos;
ALTER TABLE kos AUTO_INCREMENT = 1;

INSERT INTO kos (user_id, name, description, address, city, price_monthly, type, rooms_available, facilities, rules, images, latitude, longitude, gmaps_link, status) VALUES
(2, 'e-Kost (Khusus Putri)', 'Kos putri eksklusif di Makassar dengan fasilitas lengkap dan keamanan 24 jam. Kamar fully furnished, dekat kampus dan pusat kota. Lingkungan asri dan aman, ideal untuk mahasiswi yang mencari kenyamanan dan ketenangan.', 'Jl. Tamalanrea, Makassar', 'Makassar', 900000, 'putri', 5, '["WiFi", "AC", "Kamar Mandi Dalam", "Laundry", "CCTV", "Parkir Motor"]', 'Khusus putri. Jam malam pukul 22.00. Wajib lapor jika pulang malam.', '["kos1a.jpg"]', -5.1429322, 119.4809095, 'https://maps.app.goo.gl/hzXfGGzwQXx44V1B9', 'active'),
(3, 'Kost Putri Yuu', 'Kos putri nyaman di Makassar dengan kamar luas dan fasilitas lengkap. Lokasi strategis dekat kampus dan transportasi publik. Keamanan terjamin dengan CCTV dan akses terbatas. Cocok untuk mahasiswi yang mengutamakan kenyamanan dan keamanan.', 'Jl. Tamalanrea, Makassar', 'Makassar', 850000, 'putri', 4, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Khusus putri. Jam malam pukul 22.00. Jaga ketenangan.', '["kos2a.jpg"]', -5.1426822, 119.4808087, 'https://maps.app.goo.gl/KGFTpg7vZRwP6xWW7', 'active'),
(2, 'Kost & Penginapan Bebas (Harian dan Bulanan)', 'Kos dan penginapan di Makassar yang menerima sewa harian maupun bulanan. Fleksibel untuk mahasiswa maupun pekerja. Kamar bersih dengan fasilitas dasar yang memadai. Lokasi mudah dijangkau transportasi publik.', 'Jl. Penginapan, Makassar', 'Makassar', 600000, 'campur', 8, '["WiFi", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Jaga kebersihan bersama. Buang sampah pada tempatnya.', '["kos3a.jpg", "kos3b.jpg"]', -5.1525490, 119.4346640, 'https://maps.app.goo.gl/BRqo1N3r1Yio8wdp7', 'active'),
(3, 'Asrama Putra KPMKU Makassar', 'Asrama putra KPMKU di Makassar dengan lingkungan Islami dan disiplin. Kamar bersih dan terawat, dekat kampus. Fasilitas ibadah dan kajian rutin tersedia. Cocok untuk mahasiswa yang menginginkan lingkungan positif dan suportif.', 'Jl. KPMKU, Makassar', 'Makassar', 700000, 'putra', 10, '["WiFi", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama", "Musholla"]', 'Jam malam pukul 22.00. Wajib ikut kajian. Jaga kebersihan.', '["kos4a.jpg"]', -5.1527623, 119.4350593, 'https://maps.app.goo.gl/TgMtuyD5c9HXqTJv8', 'active'),
(2, 'Kos AK', 'Kos AK di Makassar dengan lokasi strategis dekat kampus. Kamar nyaman dengan fasilitas lengkap. Lingkungan bersih dan aman. Cocok untuk mahasiswa yang mengutamakan kenyamanan dan akses mudah.', 'Jl. AK, Makassar', 'Makassar', 750000, 'campur', 6, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Jaga kebersihan bersama. Buang sampah pada tempatnya.', '["kos5a.jpg"]', -5.1531104, 119.4351255, 'https://maps.app.goo.gl/QGB6iyvi1SXzbACm9', 'active'),
(3, 'D''RINRA KOST', 'Kos D''RINRA di Makassar dengan fasilitas hotel dan kenyamanan maksimal. Kamar fully furnished dengan AC, TV, dan kamar mandi dalam. Tersedia laundry dan cleaning service. Ideal untuk mahasiswa dan pekerja yang menginginkan kenyamanan premium.', 'Jl. Rinra, Makassar', 'Makassar', 1200000, 'campur', 4, '["WiFi", "AC", "Kamar Mandi Dalam", "TV", "Kulkas", "Laundry", "Cleaning Service", "CCTV", "Parkir Motor"]', 'Deposit 1 bulan. Minimum sewa 3 bulan. Jaga kebersihan bersama.', '["kos6a.jpg"]', -5.1528331, 119.4333990, 'https://maps.app.goo.gl/A6E4QEi8wvpyKMQw6', 'active'),
(2, 'Kost Pondok Ratu mks', 'Kos Pondok Ratu di Makassar dengan suasana nyaman dan aman. Kamar dilengkapi AC dan kamar mandi dalam. Dekat kampus dan pusat kota. Cocok untuk mahasiswa yang mencari tempat tinggal tenang dengan fasilitas memadai.', 'Jl. Pondok Ratu, Makassar', 'Makassar', 800000, 'campur', 7, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Jaga kebersihan bersama. Buang sampah pada tempatnya.', '["kos7a.jpg"]', -5.1520297, 119.4333685, 'https://maps.app.goo.gl/wwkjDFJyFJHw1V7H8', 'active'),
(3, 'SAFIRA KOST', 'Kos Safira di Makassar dengan keamanan 24 jam dan fasilitas lengkap. Kamar nyaman dengan AC dan kamar mandi dalam. Lingkungan asri dan aman. Cocok untuk mahasiswa yang mengutamakan kenyamanan dan keamanan.', 'Jl. Safira, Makassar', 'Makassar', 850000, 'campur', 5, '["WiFi", "AC", "Kamar Mandi Dalam", "Laundry", "CCTV", "Parkir Motor"]', 'Jaga kebersihan bersama. Jam malam pukul 22.00.', '["kos8a.jpg"]', -5.1514794, 119.4336541, 'https://maps.app.goo.gl/AqTTkimFQagiyRBt7', 'active'),
(2, 'Kost pondok Decoalan 77', 'Kos Pondok Decoalan 77 di Makassar dengan harga terjangkau dan fasilitas memadai. Kamar bersih dan nyaman, dekat kampus. Lingkungan ramah dan aman. Cocok untuk mahasiswa yang ingin menghemat biaya hidup.', 'Jl. Decoalan No. 77, Makassar', 'Makassar', 650000, 'campur', 6, '["WiFi", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Hemat listrik dan air. Jaga kebersihan kamar mandi bersama.', '["kos9a.jpg"]', -5.1519055, 119.4335116, 'https://maps.app.goo.gl/YxVBEj9822zf7g6G7', 'active'),
(3, 'Munas Kost', 'Kos Munas di Makassar dengan lokasi strategis dekat kampus dan pusat kota. Kamar fully furnished dengan AC dan kamar mandi dalam. Lingkungan bersih dan terawat. Ideal untuk mahasiswa dan pekerja yang menginginkan kenyamanan.', 'Jl. Munas, Makassar', 'Makassar', 900000, 'campur', 4, '["WiFi", "AC", "Kamar Mandi Dalam", "TV", "Parkir Motor", "Dapur Bersama"]', 'Jaga kebersihan bersama. Buang sampah pada tempatnya.', '["kos10a.jpg"]', -5.1511713, 119.4334566, 'https://maps.app.goo.gl/x9uN9h4MyqAnkKbY7', 'active'),
(2, 'Shafura Kost', 'Kos Shafura di Makassar dengan suasana nyaman dan aman. Kamar dilengkapi AC dan kamar mandi dalam. Dekat kampus dan fasilitas umum. Cocok untuk mahasiswa yang mencari tempat tinggal tenang dengan harga terjangkau.', 'Jl. Shafura, Makassar', 'Makassar', 750000, 'campur', 8, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Khusus putri? Tidak. Jam malam pukul 22.00. Jaga ketenangan.', '["kos11a.jpg"]', -5.1509635, 119.4336541, 'https://maps.app.goo.gl/v5Ty3jbnwfnRQcv68', 'active');
