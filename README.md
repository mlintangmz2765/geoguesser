<div align="center">
  <img src="public/geoguesser.png" alt="GeoGuesser Logo" width="200"/>
  <h1>GeoGuesser Clone</h1>
  
  <p>Web app tebak lokasi ala GeoGuessr built with Next.js 15, Socket.IO, dan Google Maps API.</p>

  [![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
  [![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
  [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.x-green?logo=node.js)](https://nodejs.org/)
  [![MySQL](https://img.shields.io/badge/MySQL-Database-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)

</div>

<br/>

## ✨ Fitur

- **Solo & Realtime Multiplayer**: Bisa main sendiri atau bikin room buat mabar sama temen secara *real-time*.
- **Custom Region**: Secara dinamis generate lokasi mulai dari global (seluruh dunia), benua, negara, sampai tingkat kota.
- **Scoring System**: Kalkulasi poin pake formula Haversine dengan pola kurva exponensial (*exponential decay*) berdasarkan seberapa presisi jarak tebakan ke lokasi asli.
- **AI Hints (Opsional)**: Terintegrasi dengan model AI (bebas milih mau pake Gemini, OpenAI, dll) buat ngasih *clue* ke player kalau lagi stuck, dengan sistem penalty skor.
- **Leaderboard**: Papan skor global buat yang berani pamer skor di mode solo.
- **Anti-Static & Border Validation**: Ada validasi otomatis buat buang *photosphere* yang item kelam atau di dalem bangunan (cek metadatanya), ditambah reverse geocoding biar posisi validasinya nggak tembus nyebrang negara kalau pas dapet area perbatasan.

## 🛠️ Tech Stack

- **Frontend**: Next.js 15 (App Router), React, TailwindCSS, Framer Motion
- **Backend & Websocket**: Node.js, Socket.IO
- **Database**: MySQL
- **Auth**: JWT + Bcrypt
- **Maps**: Google Maps JavaScript API SDK (Street View & Maps)

## 📸 Screenshots

| Login/Auth | In-Game Dashboard |
| :---: | :---: |
| ![Login Page](public/screenshots/screenshot1.png) | ![Dashboard](public/screenshots/screenshot2.png) |

## 🚀 Cara Setup Lokal

Kalau mau *running* atau *develop* di mesin lokal (contoh pake XAMPP/Laragon buat MySQL):

1. **Clone Repo**
   ```bash
   git clone https://github.com/mlintangmz2765/geoguesser.git
   cd geoguesser
   ```

2. **Setup Database**
   Bikin database kosong di MySQL (misal nama db-nya `geoguesser_db`). Terus import file `database/schema.sql` ke db tersebut.

3. **Environment (.env)**
   Copy `.env.example` jadi `.env` trus sesuaikan isinya:
   ```env
   # Database Creds
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=geoguesser_db

   # JWT Auth
   JWT_SECRET=bikin-secret-lu-yang-panjang-disini

   # Google Maps (Wajib Ada)
   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=api-key-maps-lu

   # AI Hint (Opsional)
   AI_PROVIDER=google 
   AI_MODEL=gemini-flash-latest
   AI_API_KEY=api-key-ai-lu
   ```

4. **Install Dependencies**
   ```bash
   npm install
   ```

5. **Jalanin App & Socket Server**
   Perintah ini bakal langsung *start* server Next.js sekalian server Socket.IO-nya bebarengan:
   ```bash
   npm run dev:full
   ```
   Tinggal buka deh `http://localhost:3000` di browser.

## 📦 Deployment (Production)

Buat *deploy* di VPS/Production environment yang udah jalan pake domain rill:

**Opsi 1: Pake PM2 (Native/Manual)**
1. Build aplikasi Next.js buat *production*:
   ```bash
   npm run build
   ```
2. Jalanin background process-nya pake PM2:
   ```bash
   pm2 start ecosystem.config.js
   ```
*(Note: Tinggal config Nginx reverse proxy lu buat ngarahin port 80/443 domain ke port aplikasinya, by default jalan di 3000).*

**Opsi 2: Pake Docker Compose (Recommended)**
Kalo mau gampang copas server dan biar env terisolasi, pakenya Docker aja:
1. Pastiin file `.env` udah lu isi yang bener.
2. Build & run containernya:
   ```bash
   docker-compose up -d --build
   ```

## 🔐 Security Notes
- Segala bentuk password user murni di-hash satu arah pake `bcrypt`.
- Nggak pake cookie session biasa, app ini full jalan pakai akses JWT *stateless* dengan TTL *expired*.
- Semua operasi database dijaga pake *parameterized queries* dari package bawaan driver MYSQL biar tahan SQL Injection.
- Cek koordinat dan validasi tebakan murni di-handle sama *server-side* alias backend, jadinya pemain nggak bakal bisa iseng inspect element buat nge-cheat manipulasi *score* atau ngintip koordinat asli bot.

<br>

---
Dibuat oleh [@mlintangmz2765](https://github.com/mlintangmz2765).
