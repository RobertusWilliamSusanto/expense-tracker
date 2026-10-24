# Panduan Pratinjau Demo Khusus Development (`/dev-demo`)

> **Rute Pratinjau:** `/dev-demo`  
> **Status:** KHUSUS LINGKUNGAN PENGEMBANGAN (DEV ONLY)  
> **Target Pengguna:** Pengembang dan Peninjau Lokal

---

> [!CAUTION]
> **PERINGATAN KEAMANAN DATABASE PRODUKSI:**  
> Jika berkas `.env.local` pada mesin lokal Anda masih mengarahkan kredensial ke database **Produksi**, **DILARANG MEMBUKA RUTE ROOT `"/"`**.  
> Rute root `"/"` beroperasi dalam mode pemilik dan akan memuat serta dapat mengubah data riil produksi. Untuk menguji antarmuka tanpa menyentuh database, **hanya buka rute `/dev-demo`**.

---

## 1. Karakteristik & Isolasi Teknis Rute `/dev-demo`

1. **Proteksi Produksi (404 Not Found)**:
   Rute ini memiliki penjaga lingkungan eksplisit:
   ```typescript
   if (process.env.NODE_ENV === "production") {
     notFound();
   }
   ```
   Pada build rilis produksi (`npm run build` / Vercel Production), rute `/dev-demo` secara otomatis mengembalikan HTTP 404.
2. **Nol Inisialisasi Klien Supabase**:
   Halaman ini menyuntikkan `LocalExpenseRepository` ke dalam komponen utama. Sesuai desain isolasi, klien Supabase (`createClient`) dan koneksi WebSocket Realtime **sama sekali tidak diinisialisasi**.
3. **Penyimpanan Lokal Murni**:
   Seluruh data demo tersimpan pada memori dan `localStorage` peramban di bawah kunci `betpay_demo_expenses_v1`.

---

## 2. Langkah-Langkah Menjalankan Pengujian

### Langkah 1: Jalankan Server Pengembangan Lokal
Buka terminal pada direktori proyek dan jalankan:
```bash
npm run dev
```

### Langkah 2: Buka Rute Demo Khusus
Akses peramban web Anda ke URL:
```text
http://localhost:3000/dev-demo
```
Anda akan melihat banner penanda berwarna kuning di bagian atas:  
`MODE DEMO — data hanya di browser ini. Tidak ada data yang dikirim ke database cloud.`

### Langkah 3: Verifikasi Nol Panggilan Jaringan (Network Inspection)
1. Buka fitur **Developer Tools** peramban Anda (tekan `F12` atau klik kanan -> *Inspect*).
2. Pilih tab **Network**.
3. Pada kotak filter pencarian URL, ketik: `supabase`.
4. Lakukan operasi CRUD pada antarmuka aplikasi:
   - Tambah pengeluaran baru (misal: "Kopi Kenangan", Rp25.000).
   - Edit transaksi yang ada.
   - Hapus salah satu transaksi.
   - Klik tombol **Reset Demo** pada banner atas.
5. **Hasil yang Wajib Terlihat**:
   - Kolom Network tab harus **100% KOSONG** (tidak ada satupun *request* HTTP REST atau WebSocket yang dikirimkan ke domain `supabase.co`).
   - Angka statistik dan ringkasan pengeluaran diperbarui secara instan melalui kalkulasi lokal.

### Langkah 4: Verifikasi Persistensi Penyimpanan Browser
1. Pada DevTools, buka tab **Application** (atau **Storage**).
2. Di panel kiri, klik **Local Storage** -> `http://localhost:3000`.
3. Periksa entri dengan kunci `betpay_demo_expenses_v1`.
4. Nilai JSON pada entri tersebut memuat data demo yang baru saja Anda manipulasi, terisolasi penuh dari sistem backend.
