# GeoGuesser Web Application

GeoGuesser adalah aplikasi berbasis web yang memungkinkan pengguna untuk menebak lokasi berdasarkan citra Google Street View. Aplikasi ini dikembangkan menggunakan framework Next.js 15 dan mendukung fitur multiplayer secara real-time.

![Logo](public/geoguesser.png)

## Spesifikasi Teknis

*   **Framework**: Next.js 15 (App Router)
*   **Bahasa**: TypeScript
*   **Styling**: Tailwind CSS
*   **Real-time Communication**: Socket.IO
*   **Database**: MySQL
*   **Autentikasi**: JSON Web Token (JWT) & bcrypt
*   **Data Geografis**: Integrasi Google Maps JavaScript API (Street View & Maps)

## Dokumentasi Antarmuka

| Halaman Autentikasi | Dashboard Utama |
| :---: | :---: |
| ![Login Page](public/screenshots/screenshot1.png) | ![Dashboard](public/screenshots/screenshot2.png) |

## Fitur Utama

*   **Mode Permainan**: Tersedia pilihan mode Solo dan Multiplayer.
*   **Sistem Penilaian Klaster**: Algoritma penghitungan skor yang dinamis berdasarkan radius wilayah yang dipilih (Global, Kontinen, Negara, atau Kota).
*   **Sinkronisasi Multiplayer**: Menggunakan Socket.IO untuk memastikan seluruh pemain dalam satu ruangan melihat lokasi yang identik dan status progres yang sinkron.
*   **Manajemen Riwayat**: Riwayat permainan disimpan di database dengan dukungan fitur *soft delete*.
*   **Leaderboard Elektronik**: Peringkat pemain dihitung secara otomatis berdasarkan performa permainan yang tersimpan.

## Instalasi dan Konfigurasi

### 1. Inisialisasi Database
Pastikan layanan MySQL telah berjalan, kemudian eksekusi skrip skema yang tersedia pada direktori `database/`:

```bash
mysql -u [username] -p [database_name] < database/schema.sql
```

### 2. Pengaturan Variabel Lingkungan
Salin file `.env.example` menjadi `.env` dan lengkapi parameter berikut:

```env
DB_HOST=localhost
DB_USER=geoguesser_user
DB_PASSWORD=password_anda
DB_NAME=geoguesser_final
JWT_SECRET=input_secret_key_disini
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=input_api_key_google_maps
```

### 3. Instalasi Dependensi
Jalankan perintah berikut untuk menginstal seluruh modul yang diperlukan:

```bash
npm install
```

### 4. Menjalankan Aplikasi
Untuk menjalankan server pengembangan dan server socket secara bersamaan:

```bash
npm run dev:full
```

## Prosedur Deployment

Aplikasi ini siap digunakan pada lingkungan produksi (VPS) dengan bantuan PM2.

1.  Jalankan proses *build*:
    ```bash
    npm run build
    ```
2.  Inisialisasi aplikasi menggunakan file konfigurasi ekosistem:
    ```bash
    pm2 start ecosystem.config.js
    ```

## Keamanan Data

*   **Enkripsi**: Password disimpan menggunakan hashing bcrypt.
*   **Otorisasi**: Proteksi rute diimplementasikan pada sisi klien dan server menggunakan JWT.
*   **SQL Injection Prevention**: Seluruh query database menggunakan metode *parameterized values*.
*   **Security Headers**: Konfigurasi keamanan HTTP diatur melalui `next.config.ts`.

---
Repositori ini dikelola oleh [mlintangmz2765](https://github.com/mlintangmz2765/geoguesser).
