# Security Policy

## Keamanan Aplikasi

Aplikasi GeoGuesser ini telah melalui audit keamanan dasar untuk memastikan data pengguna dan kredensial server terlindungi.

### Tindakan Keamanan yang Diimplementasikan:
1.  **Pengelolaan Kredensial**: Tidak ada rahasia (*secrets*) atau API keys yang di-*hardcode*. Semua variabel sensitif dikelola melalui file `.env` yang tidak disertakan dalam repositori publik.
2.  **Otorisasi JWT**: Semua permintaan API yang bersifat privat memerlukan token JWT yang valid.
3.  **Proteksi Rute Klien**: Halaman internal dilindungi dengan pengalihan rute otomatis untuk pengguna yang tidak terautentikasi.
4.  **Database**: Menggunakan *parameterized queries* untuk mencegah serangan SQL Injection.
5.  **Headers**: Header keamanan HTTP telah dikonfigurasi melalui Next.js config.

## Melaporkan Kerentanan

Jika Anda menemukan kerentanan keamanan dalam aplikasi ini, harap segera melaporkannya. Kami sangat menghargai bantuan Anda dalam menjaga keamanan aplikasi ini.

Harap hubungi melalui:
- **Email**: lintangmaulanazulfan@gmail.com
- **GitHub Issues**: Gunakan label "security" untuk laporan yang bersifat umum, namun untuk kerentanan kritis, disarankan melalui kontak privat.

Jangan mempublikasikan detail kerentanan secara terbuka sebelum perbaikan dilakukan.
