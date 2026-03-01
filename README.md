<div align="center">
  <img src="public/geoguesser.png" alt="GeoGuesser Logo" width="200"/>
  <h1>GeoGuesser</h1>
  
  <p>Aplikasi web interaktif tebak lokasi geografis dari seluruh dunia. Dibangun dengan fokus pada performa dan sinkronisasi <i>real-time</i> menggunakan ekosistem Next.js 15.</p>

  [![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
  [![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
  [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.x-green?logo=node.js)](https://nodejs.org/)
  [![MySQL](https://img.shields.io/badge/MySQL-Database-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)

</div>

<br/>

## ✨ Fitur Utama

- **Bermain Solo & Multiplayer**: Nikmati tantangan menebak lokasi sendirian untuk memecahkan rekor Anda sendiri, atau adu kemampuan secara langsung (*real-time*) melawan teman dan pemain lain dalam satu "room".
- **Generator Koordinat Dinamis**: Mulai permainan dari tingkat kesulitan yang Anda inginkan—entah itu acak di seluruh dunia (Global), per benua, per negara spesifik, hingga presisi tingkat kota.
- **Sistem Penilaian Haversine**: Kalkulasi skor yang sangat akurat menggunakan *decay function* berdasarkan Formula Haversine. Semakin dekat tebakan Anda ke titik asli, semakin banyak poin yang didapat.
- **Pemandu AI Fleksibel (Opsional)**: Stuck di tempat asing? Gunakan integrasi AI untuk mendapatkan petunjuk deskriptif berdasarkan lokasi Anda. Sistem ini mendukung *prompt* dinamis yang leluasa dihubungkan dengan Google (Gemini), OpenAI, atau layanan bahasa alami *provider* AI besar lainnya.
- **Leaderboard Global**: Sistem kompetitif dengan papan peringkat yang memetakan pemain-pemain terbaik berdasarkan akumulasi skor mereka.
- **Sistem Anti-Curang & Fallback Jalanan**: Kami secara aktif menggunakan validasi batas negara (*Geocoder Border Validation*) dan seleksi ketat Street View (*outdoor-only metadata*) untuk memastikan pemain selalu mendapatkan gambar jalanan yang sah, bukan *indoor* apalagi menyeberang negara.

## 🛠️ Tech Stack

- **Frontend**: Next.js 15 (App Router), React, Tailwind CSS, Framer Motion
- **Backend & Subsistem**: Node.js, Socket.IO (Arsitektur pertukaran event *real-time* dua arah)
- **Database**: MySQL (Skema relasional terkoneksi pool)
- **Autentikasi**: JWT (JSON Web Tokens) dengan layer enkripsi *bcrypt*
- **Layanan Pihak Ketiga**: Google Maps JavaScript API (Street View & Maps SDK)

## 📸 Antarmuka

| Halaman Autentikasi | Di Dalam Permainan |
| :---: | :---: |
| ![Login Page](public/screenshots/screenshot1.png) | ![Dashboard](public/screenshots/screenshot2.png) |

## 🚀 Panduan Instalasi (Development)

Untuk Anda yang ingin ikut berkontribusi atau sekadar membaca dan mencoba kode *source* ini di komputer lokal:

### Syarat Sistem Lokal
1. [Node.js](https://nodejs.org/) (Sangat disarankan versi 18.x ke atas)
2. Database [MySQL](https://www.mysql.com/) lokal yang aktif (seperti XAMPP/Laragon)

### Tahapan Setup Lokal

1. **Kloning Repositori:**
   ```bash
   git clone https://github.com/mlintangmz2765/geoguesser.git
   cd geoguesser
   ```

2. **Inisiasi Database:**
   Buat database kosong di MySQL Anda. Impor skema dasar tabel menggunakan berkas *dump* ekspor yang telah disediakan:
   ```bash
   mysql -u user_anda -p nama_database_baru < database/schema.sql
   ```

3. **Konfigurasi Environment (.env):**
   Salin berkas panduan variabel ke dalam file `.env` sistem lokal Anda:
   ```bash
   cp .env.example .env
   ```
   Buka `.env` dan lengkapi datanya, terutama konfigurasi API:
   ```env
   # Database Creds
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=rahasia
   DB_NAME=db_geoguesser

   # Pengaman Lingkungan
   JWT_SECRET=super_rahasia_dan_panjang

   # Integrasi Kunci Google Maps API (Wajib)
   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=kunci_api_maps_anda

   # Integrasi AI (Bisa Google Gemini, OpenAI, dsb - Bebas)
   AI_PROVIDER=google 
   AI_MODEL=gemini-flash-latest
   AI_API_KEY=kunci_api_ai_anda
   ```

4. **Unduh Node Modules:**
   ```bash
   npm install
   ```

5. **Jalankan Aplikasi:**
   Ketik perintah ini untuk mengeksekusi *web renderer* dan *socket state* bersamaan.
   ```bash
   npm run dev:full
   ```
   Buka `http://localhost:3000` di *web browser* dan aplikasi siap dieksplorasi.

## 📦 Deployment (Production-Ready)

Kode proyek ini pada dasarnya sudah terstruktur secara termodular sehingga siap dilempar ke peladen VPS Production yang menggunakan domain asli (bukan localhost). Anda disarankan memiliki konfigurasi TLS (SSL/HTTPS) Nginx yang mem-proxy `proxy_pass` jalur aplikasi Anda ke arah port eksekusi (*by default Port 3000*).

**Metode 1: Menggunakan PM2 Daemon**
Cara tradisional dan paling andal untuk me-*maintain* Node.js di server:
1. *Compile file project* bawaan Next.js untuk lingkungan riil: `npm run build`
2. Panggil *starter pack* Node Process Manager: `pm2 start ecosystem.config.js`

**Metode 2: Menggunakan Docker Compose (Isolasi Mutlak)**
Sangat direkomendasikan bila mesin VPS Anda berbagi *space* dengan aplikasi lain.
1. Sesuaikan fail `.env` Production Anda.
2. Kompilasi *image layer* dan hidupkan kontainer sistem di latar belakang: `docker-compose up -d --build`

## 🔐 Standar Keamanan

Kode ini dibangun dengan kewaspadaan standar atas kerentanan elementer:
- Segala jenis input sandi *client* dicerna searah (*one-way salted hash*) lewat modul `bcrypt` sebelum tidur di baris *database*.
- Pertukaran koneksi sesi menggunakan verifikasi JWT berjangka waktu (*time-to-live*) dan menolak pendekatan sesi kuki usang.
- Eksploitasi data dihajar lewat pengamanan *parameterized queries* (Bind Params SQL Injection Protection).
- Logika eksekusi tebakan dan seleksi koordinat 100% diproses di ruang Peladen (*Backend/Server-Side*) sehingga menutup kelemahan kecurangan penembakan titik atau injeksi skor dari manipulasi Console peramban *client*.

<br>

---
Dikembangkan secara penuh oleh [@mlintangmz2765](https://github.com/mlintangmz2765).
