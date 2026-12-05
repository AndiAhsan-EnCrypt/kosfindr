# KosFindr

Sistem Pencarian Kos Kolaboratif — UAS Pemrograman Web (Semester 3).

## Tech Stack
- Node.js + Express.js
- MySQL (mysql2)
- EJS (view engine)
- Bootstrap 5
- Multer (upload gambar)

## Cara Install
1. Install Node.js dan MySQL (XAMPP/Laragon).
2. Clone/copy project, lalu:
   ```bash
   npm install
   ```
3. Import database:
   ```bash
   mysql -u root < database/schema.sql
   ```
4. Buat file `.env` (opsional, ada default):
   ```
   PORT=3000
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=kos_finder
   SESSION_SECRET=kos-finder-secret-key
   ```
5. (Opsional) Konfigurasi autentikasi di `.env`:
   ```
   APP_URL=http://localhost:3000

   # SMTP untuk verifikasi email & reset password
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=emailkamu@gmail.com
   SMTP_PASS=app-password-gmail
   SMTP_FROM=KosFindr <emailkamu@gmail.com>

   # Sign in with Google
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_REDIRECT_URI=http://localhost:3000/auth/google/callback
   ```
   Jika SMTP belum diisi, link verifikasi / reset password akan ditampilkan langsung di halaman (mode development).

6. Jalankan:
   ```bash
   npm start
   # atau npm run dev
   ```
   Buka http://localhost:3000

## Akun Demo
- Admin: admin@kosfindr.com / admin123
- Pemilik: budi@email.com / pemilik123
- Mahasiswa: andi@email.com / mhs123

## Fitur
- Registrasi dengan verifikasi email + Sign in with Google
- Lupa password / reset password via email
- Cari & filter kos (kota, tipe, harga, sort)
- Detail kos, review & rating
- Favorit
- Ajukan sewa dengan DP 30% + upload bukti transfer
- Pemilik: tambah/edit/hapus kos + upload foto, kelola booking
- Admin: dashboard, kelola user/kos/review/booking

## Struktur Folder
- `config/` konfigurasi DB
- `models/` model data
- `routes/` routing
- `views/` template EJS
- `public/` aset statis & upload
- `database/schema.sql` skema + seed data
