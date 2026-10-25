# Panduan Pengujian Manual Mode Ganda (L4)

> **Status Dokumen**: `[BELUM TERUJI]`  
> **Konteks**: Lingkungan pengujian offline lokal (`feat/supabase-auth-lite`). Seluruh skenario di bawah ini telah diuji secara otomatis pada unit test (`tests/auth/dual-mode.test.ts`), namun belum dijalankan secara manual di browser karena menunggu lingkungan sandbox Supabase diaktifkan.

---

### Skenario 1: Pengunjung Anonim (Mode Demo Lokal) `[BELUM TERUJI]`
1. Buka browser dalam mode Incognito / Private Window (tanpa cookie autentikasi sebelumnya).
2. Arahkan URL ke root aplikasi: `/`.
3. **Verifikasi Visual Header**:
   - Judul aplikasi "BETPAY" dan tanggal hari ini tampil.
   - **TIDAK ADA** tombol "Masuk", "Login", "Daftar", atau "Register" di header.
   - Avatar profil bersifat netral tanpa badge "Pemilik".
4. **Verifikasi Visual Banner Demo**:
   - Banner warna oranye/amber muncul di bagian paling atas:
     `MODE DEMO — data hanya di browser ini. Tidak ada data yang dikirim ke database cloud.`
   - Terdapat tombol `Reset Demo` di samping teks banner.
5. **Verifikasi Fungsionalitas Demo**:
   - Buka Developer Tools (F12) -> Tab *Network*.
   - Tambahkan pengeluaran baru (misal: "Kopi Susu Gula Aren (Demo)" seharga Rp 22.000).
   - Periksa tab *Network*: **Nihil** request ke Supabase REST API atau GraphQL.
   - Buka Tab *Application* -> *Local Storage*: Kunci `betpay_demo_expenses_v1` bertambah dengan item baru.
   - Klik tombol `Reset Demo` di banner: data kembali di-reset ke 4 item fiktif bawaan.

---

### Skenario 2: Proteksi Halaman Dev Demo pada Lingkungan Produksi `[BELUM TERUJI]`
1. Jalankan aplikasi pada mode produksi (`NODE_ENV=production`, via `npm run build && npm start`).
2. Arahkan browser ke URL `/dev-demo`.
3. **Verifikasi Respons**:
   - Server mengembalikan status HTTP 404 (Not Found).
   - Pengunjung umum tidak dapat mengakses rute `/dev-demo` secara langsung di produksi.

---

### Skenario 3: Login Pemilik & Transisi Mode Data Asli `[BELUM TERUJI]`
1. Arahkan browser langsung ke URL khusus pemilik: `/login`.
2. Masukkan email dan password pemilik yang valid.
3. Klik tombol "Masuk ke Dashboard".
4. **Verifikasi Transisi**:
   - Halaman dialihkan ke `/` menggunakan `router.replace('/')` dan `router.refresh()`.
   - Banner oranye "MODE DEMO" **hilang**.
   - Pada header, muncul badge berwarna hijau bertuliskan **"PEMILIK"** di samping avatar.
   - Di sisi kanan header, muncul tombol **"Keluar"**.
   - Daftar transaksi yang ditampilkan bersumber dari data Supabase (bukan dari localStorage).

---

### Skenario 4: Penanganan Sesi Berakhir (Session Expiration UX) `[BELUM TERUJI]`
1. Dalam posisi login sebagai Pemilik di `/`:
2. Simulasikan sesi kedaluwarsa (misalnya dengan menghapus cookie autentikasi `sb-*-auth-token` via DevTools).
3. Lakukan salah satu aksi mutasi (tambah, edit, atau hapus transaksi).
4. **Verifikasi Modal Sesi Berakhir**:
   - Modal dialog dengan judul **"Sesi Berakhir"** muncul secara pop-up di tengah layar.
   - Pesan: *"Sesi Anda telah berakhir. Silakan masuk lagi untuk melanjutkan sinkronisasi data Anda."*
   - Terdapat tombol CTA **"Masuk Lagi"** yang mengarahkan ke `/login`.
   - **Verifikasi Keras**: Aplikasi **TIDAK** secara diam-diam beralih ke mode demo dan **TIDAK** menulis transaksi pemilik yang gagal ke localStorage.

---

### Skenario 5: Logout Pemilik `[BELUM TERUJI]`
1. Dalam posisi login sebagai Pemilik di `/`:
2. Klik tombol **"Keluar"** di header.
3. **Verifikasi**:
   - Server Action `logoutAction()` dieksekusi, cookie autentikasi dicabut.
   - Halaman dimuat ulang kembali ke `/`.
   - Aplikasi kembali berada di **Mode Demo**: banner demo oranye tampil kembali, badge "Pemilik" dan tombol "Keluar" hilang.
   - Data lokal fiktif ditampilkan kembali secara aman tanpa kebocoran data pemilik.
