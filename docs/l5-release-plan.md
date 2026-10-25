# Rencana Rilis Produksi (Production Release Plan - L5)

> [!WARNING]
> **DOKUMEN PERENCANAAN SAJA — JANGAN DIEKSEKUSI SEBELUM SELURUH RUNBOOK SANDBOX TERBUKTI SUKSES.**
> Seluruh eksekusi di database produksi dilakukan secara manual oleh pemilik proyek.

---

## 1. Ikhtisar & Strategi Rilis Zero-Downtime

Tujuan utama rencana ini adalah memindahkan aplikasi dari sistem publik tanpa autentikasi ke sistem *dual-mode* terlindungi RLS, dengan menjamin:
1. Tidak ada data transaksi yang hilang.
2. Tidak ada jendela waktu (*gap*) di mana transaksi baru dapat tertulis tanpa `user_id`.
3. Pengunjung publik lama dialihkan secara mulus ke mode demo lokal.

---

## 2. Urutan Langkah Rilis Produksi

```mermaid
flowchart TD
    A["1. Backup CSV Mandiri (75 baris, Rp 4.728.100)"] --> B["2. Buat Akun Owner di Prod Auth -> Dapatkan OWNER_UUID_PROD"]
    B --> C["3. Jalankan 00_precheck.sql di SQL Editor Prod"]
    C --> D["4. Jalankan 01_prepare_user_id.sql (Aditif, 0 Downtime)"]
    D --> E["5. Jalankan 02_backfill.sql (dengan OWNER_UUID_PROD)"]
    E --> F["6. Deploy Kode Baru ke Vercel (feat/supabase-auth-lite)"]
    F --> G["7. Verifikasi Login Owner di URL Produksi (/login)"]
    G --> H["8. Jalankan 03_enable_rls.sql (Kunci RLS & Cabut Anon)"]
    H --> I["9. Jalankan 05_verify.sql (Validasi Akhir)"]
```

### Tahap 1: Pencadangan Data & Pembuatan Identitas Pemilik
1. **Ekspor Cadangan CSV**:
   - Buka Supabase Dashboard Produksi > **Table Editor** > `expenses`.
   - Klik **Export to CSV**. Simpan berkas cadangan di media penyimpanan lokal yang aman.
   - Catat metrik kontrol: Total `75` baris, akumulasi `amount` = `Rp 4.728.100`.
2. **Pendaftaran Akun Owner Produksi**:
   - Buka Supabase Dashboard Produksi > **Authentication** > **Users**.
   - Klik **Add User** (atau gunakan alur invite). Masukkan email dan password pemilik yang kuat.
   - Salin **User UID** hasil pembuatan akun. Catat sebagai `OWNER_UUID_PROD`.

---

### Tahap 2: Persiapan Skema & Backfill (Non-Breaking)
3. **Eksekusi Precheck**:
   - Buka SQL Editor di Dashboard Produksi.
   - Jalankan [`db/migrations-draft/00_precheck.sql`](file:///d:/expense-tracker/db/migrations-draft/00_precheck.sql).
   - Pastikan tab `NOTICE` menyatakan `Precheck PASSED`. Jika terjadi galat, **STOP**.
4. **Eksekusi Indeks (`01_prepare_user_id.sql`)**:
   - Jalankan [`db/migrations-draft/01_prepare_user_id.sql`](file:///d:/expense-tracker/db/migrations-draft/01_prepare_user_id.sql).
   - Tahap ini murni aditif dan selesai seketika (< 10 ms).
5. **Eksekusi Backfill (`02_backfill.sql`)**:
   - Edit nilai variabel `v_target_owner_uuid` di [`db/migrations-draft/02_backfill.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill.sql) menjadi `OWNER_UUID_PROD`.
   - Jalankan skrip di SQL Editor.
   - **Kompatibilitas Aplikasi Lama**: Pada titik ini, aplikasi lama di produksi tetap berfungsi normal dan tidak terputus karena policy warisan `Expenses Strict *` masih aktif dan mengizinkan pembacaan melalui klausa `OR (auth.uid() IS NULL)`.

---

### Tahap 3: Deployment Aplikasi Web Baru
6. **Deploy ke Hosting Produksi (Vercel)**:
   - Gabungkan (*merge*) cabang `feat/supabase-auth-lite` ke cabang utama produksi atau picu *production deployment* di dashboard Vercel.
   - Pastikan *Environment Variables* di Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) tetap menunjuk ke instance produksi yang sah.
7. **Verifikasi Smoke Test Aplikasi Baru**:
   - Buka URL produksi di jendela penyamaran (*incognito*):
     - Rute `/` harus menampilkan antarmuka Demo Tracker dengan banner `MODE DEMO`.
   - Akses `/login` dan masuk menggunakan akun owner produksi yang baru dibuat.
   - Masuk ke dashboard pemilik dan pastikan seluruh 75 transaksi lama terlihat.

---

### Tahap 4: Penguncian RLS & Pencabutan Hak Akses Publik
8. **Eksekusi Pengetatan Keamanan (`03_enable_rls.sql`)**:
   - Jalankan [`db/migrations-draft/03_enable_rls.sql`](file:///d:/expense-tracker/db/migrations-draft/03_enable_rls.sql) di SQL Editor.
   - **Momen Transisi Kritis**:
     - Di detik ini, seluruh hak `anon` dicabut dan 8 policy lama dihapus.
     - Kueri anonim dari luar tidak lagi memiliki izin akses ke tabel `expenses`.
     - Karena aplikasi web baru sudah terpasang, pengguna publik tetap mendapatkan pengalaman mulus di mode demo lokal tanpa error 500.
     - Penulisan data baru tanpa `user_id` mustahil terjadi karena `user_id` telah dikunci `NOT NULL` dan dilindungi oleh policy `WITH CHECK ((select auth.uid()) = user_id)`.
9. **Verifikasi Pasca-Rilis (`05_verify.sql`)**:
   - Jalankan [`db/migrations-draft/05_verify.sql`](file:///d:/expense-tracker/db/migrations-draft/05_verify.sql).
   - Pastikan seluruh pengujian otorisasi menghasilkan status `SUKSES`.

---

## 3. Jendela Waktu & Dampak Pengguna
- **Waktu Eksekusi Skrip Database**: ~1 hingga 2 menit total di SQL Editor.
- **Waktu Deployment Vercel**: ~1 hingga 3 menit.
- **Downtime Operasional**: **0 Detik (Zero-Downtime)**. Pengguna publik tidak mengalami halaman *crash* atau *blank page*.

---

## 4. Kriteria Pembatalan (*Abort Criteria*) & Rencana Rollback

### Kriteria Pembatalan
Eksekusi rilis wajib **SEGERA DIHENTIKAN** jika salah satu dari kondisi berikut terjadi:
1. `00_precheck.sql` memicu `RAISE EXCEPTION`.
2. `02_backfill.sql` melaporkan sisa baris `user_id NULL > 0` atau jumlah baris ter-update bukan 75.
3. Login owner di `/login` gagal memvalidasi kredensial atau mengalami galat sesi.
4. Terjadi galat 500 saat memuat statistik atau daftar transaksi pemilik.

### Prosedur Rollback Cepat
Jika kriteria pembatalan terpenuhi:
1. **Rollback Database**: Buka SQL Editor dan segera jalankan seluruh isi berkas:
   [`db/migrations-draft/04_rollback.sql`](file:///d:/expense-tracker/db/migrations-draft/04_rollback.sql).
   - Tindakan ini dalam < 1 detik memulihkan seluruh 8 policy lama, mengembalikan sifat `SECURITY DEFINER`, dan membuka kembali hak baca/tulis `anon`.
2. **Rollback Aplikasi Web**: Di dashboard Vercel, lakukan *Instant Rollback* (*Redeploy*) ke build produksi sebelumnya (`main` lama).
3. **Restorasi Data**: Jika terjadi anomali data yang merusak baris transaksi, gunakan file CSV cadangan yang diunduh pada Tahap 1.
