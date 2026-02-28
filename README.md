# GeoGuesser Web Application

GeoGuesser adalah aplikasi berbasis web interaktif yang menantang pemain untuk menebak lokasi geografis dari seluruh dunia hanya dengan berbekal citra udara atau jalanan (Google Street View). Dibangun dengan fokus pada performa dan sinkronisasi *real-time*, aplikasi ini dikembangkan menggunakan framework Next.js 15 dan mendukung permainan baik secara Solo maupun Multiplayer kompetitif.

![Logo](public/geoguesser.png)

## Spesifikasi Teknis Utama

* **Frontend**: Next.js 15 (App Router), React, Tailwind CSS, Framer Motion
* **Backend**: Node.js, Socket.IO untuk komunikasi *real-time*
* **Database**: MySQL dengan skema relasional teroptimasi
* **Autentikasi**: JSON Web Token (JWT) yang aman dilengkapi *hashing* bcrypt
* **Integrasi Pihak Ketiga**: Google Maps JavaScript API (Street View & Maps), Dukungan arsitektur AI modular (Google Gemini, OpenAI, dll.)

## Fitur Unggulan

| Halaman Autentikasi | Dashboard Utama |
| :---: | :---: |
| ![Login Page](public/screenshots/screenshot1.png) | ![Dashboard](public/screenshots/screenshot2.png) |

* **Bermain Solo & Multiplayer**: Nikmati tantangan menebak lokasi sendirian atau berkompetisi langsung melawan pemain lain dalam satu arena secara seketika (*real-time*).
* **Algoritma Klaster Dinamis**: Sistem koordinat dinamis memastikan rentang lokasi yang dipilih beragam—mulai dari skala Global hingga spesifik di tingkat Kota—sehingga kurva kesulitan dapat disesuaikan.
* **Sistem Penilaian (Scoring)**: Kalkulasi skor berbasis eponensial (*decay function*) pada Haversine Formula, di mana presisi jarak tebakan sangat memengaruhi perolehan poin.
* **Fitur AI Pemandu**: Integrasi opsional dengan model *Generative AI* untuk memberikan petunjuk deskriptif di tengah permainan, didukung dengan mekanisme penalti skor yang berimbang.
* **Riwayat & Leaderboard**: Hasil pencapaian per ronde disimpan secara presisi dan dipetakan ke dalam papan peringkat global bergengsi.

## Prasyarat Lingkungan

Pastikan sistem atau server Anda sudah siap dengan modul berikut:
* Node.js (v18.x atau lebih baru disarankan)
* MySQL Server
* Docker & Docker Compose (Sangat disarankan untuk *deployment* isolasi produksi)

## Panduan Instalasi

1. **Persiapan Database**
   Buat database baru di ekosistem MySQL Anda, lalu eksekusi *dump* skema yang tersedia:
   ```bash
   mysql -u username -p database_name < database/schema.sql
   ```

2. **Konfigurasi Environment**
   Salin file konfigurasi bawaan `.env.example` ke `.env` lalu sesuaikan parameter kredensial Anda:
   ```env
   DB_HOST=localhost
   DB_USER=your_db_username
   DB_PASSWORD=your_db_password
   DB_NAME=your_db_name
   JWT_SECRET=your_jwt_secret_key

   # Konfigurasi Google Maps
   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_google_maps_api_key

   # Integrasi AI Opsional
   AI_PROVIDER=google # Opsi: google, openai, custom
   AI_MODEL=gemini-flash-latest
   AI_API_KEY=your_ai_api_key
   ```

3. **Instalasi Dependensi**
   Unduh semua dependensi paket *node modules* di *root directory*:
   ```bash
   npm install
   ```

4. **Menjalankan Server (Development)**
   Gunakan perintah siap pakai berikut untuk menjalankan server Web (Next.js) dan server Socket.IO sekaligus:
   ```bash
   npm run dev:full
   ```
   Aplikasi Web (Next.js) dan modul *real-time* (Socket.IO) akan berjalan serentak. Anda dapat mengakses antarmuka melalui peramban pada alamat *host* yang telah Anda konfigurasi (secara *default* beroperasi pada *port* 3000).

## Deployment (Production)

Kode sumber ini telah dilengkapi dengan beberapa metode *deployment* untuk mempermudah operasional server.

### Opsi 1: Ekosistem PM2

1. *Compile* modul aplikasi Next.js:
   ```bash
   npm run build
   ```
2. Jalankan dan pertahankan *runtime* menggunakan ekosistem PM2:
   ```bash
   pm2 start ecosystem.config.js
   ```

### Opsi 2: Kontainer Docker (Direkomendasikan)

Bila Anda menggunakan ekologi berbasis kontainer, layanan (*web* dan *socket*) dapat diisolasi dan dijalankan secara instan melalui Docker Compose:

1. Pastikan Anda telah menyesuaikan file `.env`.
2. Lakukan proses *built-up* dan eksekusi integrasi kontainer dengan memanggil:
   ```bash
   docker-compose up -d --build
   ```
Aplikasi secara terpusat akan dikemas (*containerized*) dan terekspos sesuai konfigurasi *port* yang diterapkan.

## Keamanan & Arsitektur

Kode telah disusun dengan prinsip keamanan solid: semua *password* mengalami *hashing* satu arah via bcrypt sebelum menyentuh lapisan *storage*. Komunikasi *stateful* antar-*client* dan *server* diamankan menggunakan kunci JWT berbasis waktu (TTL), dan seluruh kueri basis data memanfaatkan *parameterized binding* untuk mencegah eksploitasi SQL Injection.

---
Dikembangkan secara mandiri oleh [mlintangmz2765](https://github.com/mlintangmz2765/geoguesser).
