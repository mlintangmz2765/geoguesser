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

- **Bermain Solo & Multiplayer**: Nikmati tantangan menebak lokasi secara mandiri untuk memecahkan rekor Anda sendiri, atau bersaing secara tatap muka (*real-time*) beserta pemain lain di dalam satu ruang (*room*).
- **Generator Koordinat Dinamis**: Mulai permainan dari tingkat kesulitan yang dapat disesuaikan—mulai dari acak secara global, per benua, negara spesifik, hingga ke tingkat presisi wilayah kota.
- **Sistem Penilaian Haversine**: Perhitungan skor yang sangat presisi memanfaatkan kurva penyusutan (*exponential decay*) berdasarkan Formula Haversine. Semakin akurat jarak tebakan dari letak posisi aslinya, semakin tinggi poin yang dapat diraih.
- **Pemandu Kecerdasan Buatan (Opsional)**: Aplikasi ini mendukung pelibatan kecerdasan buatan (*AI*) untuk menyajikan deskripsi atau petunjuk pencerahan dari sebuah lokasi. Sistem dinamis ini mendukung integrasi fleksibel dengan penyedia model AI pihak ketiga seperti Google (Gemini) maupun OpenAI.
- **Papan Peringkat Global (Leaderboard)**: Mengusung semangat kompetitif melalui pencatatan log permainan secara terpusat untuk menentukan jajaran petebak letak geografis paling mahir.
- **Validasi Teritorial & Eksterior**: Menggunakan pemeriksaan *Geocoder Border Validation* serta penyaringan metadatanya agar rute penjelajahan di *Street View* selalu berada dalam rute eksterior fungsional; mendelegitimasi peluang tertangkapnya panorama *indoor* yang redup ataupun malfungsi perhitungan jarak kompilasi batas geografi luar negeri.

## 🛠️ Tumpukan Teknologi (Tech Stack)

- **Frontend**: Next.js 15 (App Router), React, Tailwind CSS, Framer Motion
- **Backend & Subsistem Websocket**: Node.js, Socket.IO (Arsitektur pesan peristiwa *real-time*)
- **Database**: MySQL (Skema relasional yang dilengkapi optimasi pertukaran dan pemeliharaan koneksi *pool*)
- **Autentikasi**: JWT (JSON Web Tokens) dengan mekanisme sandi searah (*bcrypt*)
- **Layanan Pihak Ketiga**: Google Maps JavaScript API SDK (Termasuk rendering 360-derajat *Street View* & kalkulasi topografi lintasan peta)

## 📸 Antarmuka

| Halaman Autentikasi | Dasbor Permainan |
| :---: | :---: |
| ![Login Page](public/screenshots/screenshot1.png) | ![Dashboard](public/screenshots/screenshot2.png) |

## 🚀 Panduan Kustomisasi Internal (Development)

Apabila Anda bermaksud membedah ataupun melakukan tinjauan internal basis kode pada lingkungan *sandbox* atau komputasi personal Anda:

### Spesifikasi Awal Lingkungan Mandiri
1. [Node.js](https://nodejs.org/) (Versi 18.x atau yang lebih mutakhir).
2. [MySQL](https://www.mysql.com/) RDBMS fungsional.

### Persiapan Direktori & Inisialisasi

1. **Pengambilan Repositori Utama:**
   Salin direktori kode sumber dari ekosistem Git menuju mesin Anda:
   ```bash
   git clone https://github.com/mlintangmz2765/geoguesser.git
   cd geoguesser
   ```

2. **Inisialisasi Basis Data:**
   Persiapkan *database* khusus pada MySQL Anda. Kemudian, impor struktur skema dasar menggunakan berkas ekstensi ekspor yang telah terlampir:
   ```bash
   mysql -u nama_pengguna_anda -p nama_database_baru < database/schema.sql
   ```

3. **Konfigurasi Lingkungan Variabel (.env):**
   Gandakan struktur referensi berkas `.env` ke direktori asalnya:
   ```bash
   cp .env.example .env
   ```
   Lengkapi seluruh parameternya yang relevan secara internal, terutama pada bagian konjungsi pihak ketiga:
   ```env
   # Kredensial Database
   DB_HOST=127.0.0.1
   DB_USER=root
   DB_PASSWORD=kata_sandi_anda
   DB_NAME=nama_database_anda

   # Kunci Rahasia Lingkungan Server
   JWT_SECRET=susun_frasa_rahasia_anda

   # Integrasi Kunci Google Maps API (Wajib)
   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=kunci_api_maps_anda

   # Opsi Otomatisasi AI
   AI_PROVIDER=google 
   AI_MODEL=gemini-flash-latest
   AI_API_KEY=kunci_api_ai_anda
   ```

4. **Instalasi Paket Ketergantungan (Dependencies):**
   ```bash
   npm install
   ```

5. **Peluncuran Aplikasi:**
   Ketikkan perintah ini guna mengeksekusi kerangka perenderan visual berikut jembatan penukar data berkesinambungan seketika.
   ```bash
   npm run dev:full
   ```
   Aplikasi dapat dievaluasi via *browser* komputasi lokal tanpa perlu mengasosiasikannya dengan peladen eksternal.

## 📦 Panduan Peluncuran Mode Produksi (Deployment)

Aplikasi Web ini telah dimodularisasi penuh agar selaras dengan lingkungan penempatan infrastruktur awan berskala publik. Sebagai prasyarat standar kelayakan eksternal, sangat disarankan adanya penerapan mekanisme pendelegasian lalu lintas dari *port* internal menuju antarmuka standar (*reverse proxy* berbasis Nginx) lengkap beserta perlindungan kanal TLS terenkripsi (SSL/HTTPS). 

**Pilihan Pertama: Pemanfaatan Manajer Proses Node (PM2)**
Pola tradisional nan andal guna menopang siklus rute eksekusi Node.js agar bersiaga secara proaktif di instalasi *server*:
1. Konstruksikan finalisasi *bundle* siap edar:
   ```bash
   npm run build
   ```
2. Eksitusikan *script runtime* stabil pada latar belakang:
   ```bash
   pm2 start ecosystem.config.js
   ```

**Pilihan Kedua: Pemanfaatan Lingkungan Container/Isolasi (Docker Compose) — Direkomendasikan**
Menghadirkan stabilitas konfigurasi kokoh yang mengeliminasi kejanggalan tabrakan dari dependensi lintas ekosistem pada instalasi peranti lunak berbarengan:
1. Pastikan kecocokan paramater absolut di dalam `.env` infrastruktur tersebut.
2. Inisiasi dan susun kompilasi instansi kontainer pada mode tenang:
   ```bash
   docker-compose up -d --build
   ```

## 🔐 Pemastian Standardisasi Keamanan

Kerangka logika dan reka bentuk interkoneksi piranti lunak ini dilindungi dari peluang eksploitasi konvensional:
- Segala rupa bentuk translasi masukan sandi klien disalurkan lewati metode pengacakan tertutup (*one-way salted hash*) memanfaatkan librari algoritma `bcrypt` sebelum disematkan permanen di pita penyimpanan data.
- Autorisasi perpindahan antarmuka dilindungi secara tak nampak (stateless) memakai perizinan berkala instrumen JSON Web Token (JWT) yang mendegradasi secara efisien bahaya interupsi memori variabel sesi kuki klasik.
- Kemungkinan pengerusakan dan bocor kueri letak database (*SQL Injection Attack*) terkunci di seluruh interaksi mutlak akibat keabsahan implementasi penyelarasan injeksi berlapis konektor *parameterized execution*.
- Modulasi perhitungan kalkulasi validasi tebeakan jarak maupun inisiator seleksi radius koordinat tersimpan 100% mutlak dan terisolir pada bilik peladen awan (*Server-Side Engine*), secara efektif memustahilkan tindak penyetelan manipulasi curang dari para peretas maupun celah inspeksi antarmuka memori eksterior klien.

<br>

---
Dikembangkan secara mandiri oleh [@mlintangmz2765](https://github.com/mlintangmz2765).
