# Panduan Deployment GeoGuesser ke VPS

Dokumen ini menjelaskan cara melakukan *pull* kode dari GitHub dan menjalankannya di server VPS Anda. Tersedia dua metode utama: **PM2 (Konvensional)** dan **Docker (Direkomendasikan)**.

## Persiapan Awal di VPS

1.  **Clone Repositori**:
    ```bash
    git clone https://github.com/mlintangmz2765/geoguesser.git
    cd geoguesser
    ```

2.  **Konfigurasi Environment**:
    Salin file contoh env dan sesuaikan nilainya:
    ```bash
    cp .env.example .env
    nano .env
    ```
    *Isi `DB_PASSWORD`, `JWT_SECRET`, dan `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.*

---

## Metode 1: PM2 (Tanpa Docker)

Gunakan metode ini jika Anda sudah menginstal Node.js dan MySQL secara manual di VPS.

### 1. Inisialisasi Database
```bash
mysql -u root -p < database/schema.sql
```

### 2. Instalasi & Build
```bash
npm install
npm run build
```

### 3. Jalankan Aplikasi
Aplikasi ini menggunakan `ecosystem.config.js` untuk menjalankan Next.js dan Socket server secara bersamaan:
```bash
pm2 start ecosystem.config.js
pm2 save
```

---

## Metode 2: Docker Compose (Paling Mudah)

Gunakan metode ini jika Anda ingin sistem yang terisolasi dan otomatis (database akan otomatis dikelola oleh Docker).

### 1. Jalankan Stack
Pastikan Docker dan Docker Compose sudah terinstal, lalu cukup jalankan:
```bash
docker-compose up -d
```
*Docker akan otomatis membaca `database/schema.sql` saat pertama kali menjalankan database.*

### 2. Monitoring
```bash
docker-compose logs -f
```

---

## Tips Tambahan

*   **Pembaruan Kode (Update)**:
    Jika ada perubahan baru di GitHub, jalankan:
    ```bash
    git pull origin main
    # Jika menggunakan PM2:
    npm install && npm run build && pm2 restart all
    # Jika menggunakan Docker:
    docker-compose up -d --build
    ```
*   **SSL/HTTPS**: Sangat disarankan untuk menggunakan **Nginx sebagai Reverse Proxy** dan **Certbot** untuk mengaktifkan HTTPS agar fitur Street View dan lokasi berjalan maksimal.

---
Dokumentasi teknis GeoGuesser.
