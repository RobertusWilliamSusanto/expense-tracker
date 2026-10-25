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

### D. Penegakan Row Level Security (RLS) & Tantangan Deteksi Sesi Berakhir pada Operasi Read
- **Karakteristik Silent Filter PostgREST di Bawah RLS**:  
  Di bawah kebijakan RLS PostgreSQL (`auth.uid() = user_id`), permintaan `SELECT` menggunakan token yang telah kedaluwarsa atau peran `anon` akan mengembalikan array kosong (`[]`) dengan kode status `HTTP 200 OK` tanpa memunculkan galat (*error*).
- **Ketiadaan Notifikasi Otomatis pada Jalur Baca Klien**:  
  Jalur baca data pemilik via browser client (`SupabaseExpenseRepository.list()` yang menggunakan `createBrowserClient`) tidak otomatis menyadari bahwa sesi telah kedaluwarsa, karena query berhasil dengan hasil 0 baris.
- **Konsekuensi UX Tanpa Deteksi Aktif**:  
  Jika pemilik berada di dashboard dan token sesinya kedaluwarsa, pemanggilan `list()` di browser akan mengembalikan data kosong sehingga aplikasi menampilkan pesan keliru *"Belum ada pengeluaran"*, bukan memunculkan modal peringatan *"Sesi Berakhir"*.
- **Pekerjaan Desain Wajib L5**:  
  Mekanisme deteksi sesi berakhir pada jalur pembacaan (*read path session expiration detection*) wajib dirancang (misalnya dengan menyinkronkan pembacaan data bersama pengecekan `getUser()` atau respons status middleware) dan dibuktikan perilakunya secara otomatis di lingkungan proyek sandbox Supabase.
- **Risiko Jika Dijalankan Tanpa Introspeksi & Sandbox**:  
  Mengaktifkan RLS tanpa pengujian terisolasi di sandbox berisiko memutus akses pembacaan data pemilik di produksi (*lockout*) atau menyembunyikan galat autentikasi dalam bentuk array kosong.

---

## 3. Komitmen Eksekusi L5 di Masa Depan
1. **0 BIAYA (Rp0)**: Seluruh pengujian dan database sandbox menggunakan paket gratis Supabase (Free Tier kedua).
2. **Uji Coba Sandbox Terlebih Dahulu**: Skrip migrasi dan RLS wajib lolos pengujian integrasi (`npm run test:integration`) di sandbox sebelum diajukan ke lingkungan produksi.
3. **Tanpa SQL Eksekusi Prematur**: Tidak ada query atau skrip SQL migrasi yang ditulis pada fase ini sebelum data introspeksi resmi tersedia.
