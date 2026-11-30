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

-- Contoh Mahasiswa (password: mhs123)
INSERT INTO users (name, email, password, phone, role) VALUES
('Andi Pratama', 'andi@email.com', '$2a$10$L/3WCBWUMbZ23HsfCoGYj.13UeGmH0U2/NbtLW8WQP5hdCUbhvYKO', '081200112233', 'mahasiswa'),
('Siti Rahma', 'siti@email.com', '$2a$10$L/3WCBWUMbZ23HsfCoGYj.13UeGmH0U2/NbtLW8WQP5hdCUbhvYKO', '081344556677', 'mahasiswa');

-- Data Kos (Sulawesi Selatan)
INSERT INTO kos (user_id, name, description, address, city, price_monthly, type, rooms_available, facilities, rules, images, status) VALUES
(2, 'Kos Putra Tamalanrea', 'Kos putra strategis di Tamalanrea, Makassar, hanya 5 menit dari Universitas Hasanuddin. Kamar luas dengan ventilasi baik, lingkungan tenang dan aman. Fasilitas lengkap dengan WiFi cepat dan dapur bersama yang bersih. Cocok untuk mahasiswa UNHAS dan sekitarnya yang mengutamakan kenyamanan dan akses mudah ke kampus.', 'Jl. Tamalanrea Raya No. 12', 'Makassar', 800000, 'putra', 6, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Tidak boleh membawa hewan peliharaan. Jam malam pukul 23.00. Jaga kebersihan bersama.', '["kos1a.jpg", "kos1b.jpg"]', 'active'),
(3, 'Kos Putri Pettarani', 'Kos khusus putri di kawasan Pettarani, Makassar, dengan keamanan 24 jam dan akses kartu. Kamar fully furnished dengan kasur, lemari, dan meja belajar. Dekat pusat perbelanjaan dan halte bus, memudahkan mobilitas. Lingkungan asri dan aman, ideal untuk mahasiswi yang mencari kenyamanan dan ketenangan.', 'Jl. A. P. Pettarani No. 7', 'Makassar', 1000000, 'putri', 4, '["WiFi", "AC", "Kamar Mandi Dalam", "Laundry", "CCTV", "Parkir Motor"]', 'Khusus putri. Jam malam pukul 22.00. Wajib lapor jika pulang malam.', '["kos2a.jpg"]', 'active'),
(2, 'Kos Campur Panakkukang', 'Kos modern dengan desain minimalis di Panakkukang, Makassar, cocok untuk mahasiswa maupun pekerja muda. Setiap kamar dilengkapi AC dan kamar mandi dalam, dengan area parkir luas. Lingkungan bersih dan terawat, dekat berbagai tempat makan dan mall. Harga kompetitif untuk fasilitas yang ditawarkan.', 'Jl. Boulevard No. 18', 'Makassar', 900000, 'campur', 8, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Parkir Mobil", "Dapur Bersama", "Ruang Tamu"]', 'Jaga kebersihan bersama. Buang sampah pada tempatnya. Tamu lawan jenis hanya di ruang tamu.', '["kos3a.jpg", "kos3b.jpg"]', 'active'),
(3, 'Kos Putra Unhas', 'Kos putra ekonomis dekat kampus Universitas Hasanuddin di Tamalanrea. Kamar sederhana namun bersih dengan fasilitas dasar yang memadai. Lingkungan ramah dan aman, cocok untuk mahasiswa yang ingin menghemat biaya hidup. Pemilik fleksibel dan mudah diajak komunikasi.', 'Jl. Perintis Kemerdekaan No. 9', 'Makassar', 700000, 'putra', 10, '["WiFi", "Kamar Mandi Luar", "Parkir Motor", "Dapur Bersama"]', 'Hemat listrik dan air. Jaga kebersihan kamar mandi bersama.', '["kos4a.jpg"]', 'active'),
(2, 'Kos Putri Antang', 'Kos putri nyaman di kawasan Antang, Makassar, dengan harga terjangkau. Kamar dilengkapi AC dan kamar mandi dalam, lingkungan tenang. Keamanan terjamin dengan CCTV dan akses terbatas. Cocok untuk mahasiswi yang menginginkan kenyamanan dan keamanan dengan budget hemat.', 'Jl. Antang Raya No. 4', 'Makassar', 650000, 'putri', 5, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama", "CCTV"]', 'Khusus putri. Jam malam pukul 22.00. Jaga ketenangan.', '["kos5a.jpg"]', 'active'),
(3, 'Kos Campur Gowa', 'Kos campur di Sungguminasa, Gowa, dekat kampus UIN Alauddin. Fasilitas lengkap dengan area parkir luas dan dapur bersama. Lingkungan bersih, tenang, dan aman. Harga terjangkau untuk mahasiswa yang kuliah di Gowa atau Makassar selatan.', 'Jl. Sultan Hasanuddin No. 21', 'Sungguminasa', 600000, 'campur', 7, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Parkir Mobil", "Dapur Bersama"]', 'Jaga kebersihan bersama. Buang sampah pada tempatnya. Tamu lawan jenis hanya di ruang tamu.', '["kos6a.jpg"]', 'active'),
(2, 'Kos Putra Maros', 'Kos putra sederhana di Maros, dekat Bandara Sultan Hasanuddin dan kampus. Kamar bersih dengan fasilitas dasar yang memadai. Lingkungan ramah dan aman, cocok untuk mahasiswa atau pekerja yang mobilitas tinggi. Pemilik supportif dan mudah dihubungi.', 'Jl. Poros Maros No. 15', 'Maros', 550000, 'putra', 9, '["WiFi", "Kamar Mandi Luar", "Parkir Motor", "Dapur Bersama"]', 'Hemat listrik dan air. Jaga kebersihan kamar mandi bersama.', '["kos7a.jpg"]', 'active'),
(3, 'Kos Putri Bone', 'Kos putri nyaman di Watampone, Bone, dengan suasana tenang dan aman. Kamar dilengkapi AC dan kamar mandi dalam. Dekat pusat kota dan fasilitas umum. Cocok untuk mahasiswi yang mencari tempat tinggal jauh dari rumah dengan harga terjangkau.', 'Jl. Ahmad Yani No. 6', 'Watampone', 500000, 'putri', 6, '["WiFi", "AC", "Kamar Mandi Dalam", "Parkir Motor", "Dapur Bersama"]', 'Khusus putri. Jam malam pukul 22.00. Jaga ketenangan dan kebersihan.', '["kos8a.jpg"]', 'active'),
(2, 'Kos Campur Parepare', 'Kos campur di Parepare dengan lokasi strategis dekat kampus dan pusat kota. Kamar fully furnished dengan AC dan kamar mandi dalam. Lingkungan bersih dan terawat, dengan akses transportasi mudah. Ideal untuk mahasiswa dan pekerja yang menginginkan kenyamanan.', 'Jl. Jenderal Sudirman No. 21', 'Parepare', 750000, 'campur', 5, '["WiFi", "AC", "Kamar Mandi Dalam", "TV", "Parkir Motor", "Dapur Bersama"]', 'Jaga kebersihan bersama. Buang sampah pada tempatnya. Tamu lawan jenis hanya di ruang tamu.', '["kos9a.jpg"]', 'active'),
(3, 'Kos Putra Makassar Baru', 'Kos putra premium di Makassar dengan fasilitas hotel dan lokasi strategis dekat transportasi publik. Kamar fully furnished dengan AC, TV, dan kamar mandi dalam. Tersedia cleaning service dan laundry. Ideal untuk mahasiswa dan pekerja yang menginginkan kenyamanan maksimal.', 'Jl. Urip Sumoharjo No. 4', 'Makassar', 950000, 'putra', 4, '["WiFi", "AC", "Kamar Mandi Dalam", "TV", "Kulkas", "Laundry", "Cleaning Service", "CCTV", "Parkir Motor"]', 'Deposit 1 bulan. Minimum sewa 3 bulan. Jaga kebersihan bersama.', '["kos10a.jpg"]', 'active');
