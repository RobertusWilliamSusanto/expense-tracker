# Kesiapan Langkah L5 (L5 Readiness Checklist)

> **Status Saat Ini**: `TERBLOKIR (BLOCKED)`  
> **Kepatuhan Aturan**: Dilarang mengeksekusi SQL, dilarang menyentuh database, dilarang membuat berkas migrasi SQL eksekusi sampai seluruh prasyarat wajib dipenuhi dan dikonfirmasi langsung oleh pemilik.

---

## 1. Status Prasyarat Wajib Sebelum L5

| No | Prasyarat Wajib | Status Saat Ini | Syarat Pembukaan Blokir |
| :--- | :--- | :--- | :--- |
| **1** | **Hasil Introspeksi Skema Produksi** | `BELUM TERSEDIA` | Pemilik menjalankan kueri introspeksi di Supabase SQL Editor produksi dan menempelkan hasilnya ke percakapan. |
| **2** | **Proyek Sandbox Supabase (`dev-sandbox`)** | `BELUM TERSEDIA` | Pemilik membuat proyek Supabase kedua (Free Tier), mengonfigurasi kredensial lokal ke sandbox, dan menyatakan konfirmasi eksplisit: **"SANDBOX READY"**. |

---

## 2. Butir-Butir Pekerjaan L5 yang TERBLOKIR

Berikut adalah daftar pekerjaan arsitektur L5 yang berstatus **TERBLOKIR** dan **DILARANG** dikerjakan sebelum kedua prasyarat di atas terpenuhi:

### A. Migrasi Kolom `user_id` pada Tabel `public.expenses`
- **Penyebab Blokir**: Struktur skema tabel `public.expenses` pada database produksi saat ini belum diketahui secara pasti (apakah kolom `user_id` sudah ada, apa tipe datanya, dan bagaimana constraint nullability-nya).
- **Risiko Jika Dijalankan Tanpa Introspeksi**: Berpotensi merusak skema produksi, memicu *downtime*, atau menyebabkan kegagalan constraint bila ada data historis yang belum memiliki asosiasi user ID.

### B. Definisi Fungsi Stored Procedure `get_expense_stats`
- **Penyebab Blokir**: Definisi asli fungsi `get_expense_stats` yang saat ini terpasang di produksi belum terverifikasi. Sesuai prinsip *Plan Lite*, fungsi ini **tidak boleh ditulis ulang dari nol**, melainkan mengadopsi logika asli produksi dan hanya mengubah sifat keamanannya (`SECURITY INVOKER` dan pencabutan hak eksekusi dari role `anon`).
- **Risiko Jika Dijalankan Tanpa Introspeksi**: Ketidakcocokan format field atau penanganan batas waktu zona WIB (*Asia/Jakarta*) dengan parser `fetchExpenseStats()` di frontend.

### C. Pencabutan Publikasi Supabase Realtime
- **Penyebab Blokir**: Belum diketahui apakah tabel `public.expenses` di database produksi saat ini terdaftar pada publikasi bawaan `supabase_realtime` atau tidak.
- **Risiko Jika Dijalankan Tanpa Introspeksi**: Mengeksekusi pencabutan pada publikasi yang tidak ada atau salah nama dapat memicu galat eksekusi SQL.

### D. Penegakan Row Level Security (RLS) & Policies
- **Penyebab Blokir**: Pembuatan policy RLS untuk operasi `SELECT`, `INSERT`, `UPDATE`, dan `DELETE` berbasis `auth.uid() = user_id` membutuhkan validasi langsung di lingkungan nyata (sandbox) untuk membuktikan bahwa pengunjung anonim menerima 0 baris dan pemilik menerima seluruh baris miliknya.
- **Risiko Jika Dijalankan Tanpa Introspeksi**: Mengaktifkan RLS tanpa pengujian terisolasi di sandbox berisiko memutus akses pembacaan data pemilik di produksi (*lockout*).

---

## 3. Komitmen Eksekusi L5 di Masa Depan
1. **0 BIAYA (Rp0)**: Seluruh pengujian dan database sandbox menggunakan paket gratis Supabase (Free Tier kedua).
2. **Uji Coba Sandbox Terlebih Dahulu**: Skrip migrasi dan RLS wajib lolos pengujian integrasi (`npm run test:integration`) di sandbox sebelum diajukan ke lingkungan produksi.
3. **Tanpa SQL Eksekusi Prematur**: Tidak ada query atau skrip SQL migrasi yang ditulis pada fase ini sebelum data introspeksi resmi tersedia.
