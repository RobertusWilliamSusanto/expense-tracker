# Rencana Rilis Produksi (Production Release Plan - L5)

> [!WARNING]
> **DOKUMEN PERENCANAAN SAJA — JANGAN DIEKSEKUSI SEBELUM SELURUH RUNBOOK SANDBOX TERBUKTI SUKSES.**
> Seluruh eksekusi di database produksi dilakukan secara manual oleh pemilik proyek.

---

## 1. Ikhtisar & Strategi Rilis Downtime Ringan Terkontrol

Tujuan utama rencana ini adalah memindahkan aplikasi dari sistem publik tanpa autentikasi ke sistem *dual-mode* terlindungi RLS, dengan strategi **downtime ringan terkontrol** (*controlled minimal disruption*):
1. Menjamin integritas data: tidak ada data riil yang hilang atau tertimpa.
2. Memitigasi jendela waktu di mana transaksi baru tertulis tanpa `user_id` antara backfill dan penegakan RLS.
3. Mengakui secara jujur bahwa sesi/tab browser pengunjung yang masih membuka antarmuka lama akan mengalami kekosongan data atau penolakan kueri setelah hak akses `anon` dicabut pada langkah 03, sampai browser memuat aset bundel web baru yang menyediakan mode demo lokal.

---

## 2. Urutan Langkah Rilis Produksi

```mermaid
flowchart TD
    A["1. Backup CSV Mandiri Awal (75 baris, Rp 4.728.100)"] --> B["2. Matikan Sign-Up Publik di Supabase Auth Prod"]
    B --> C["3. Buat Akun Owner di Prod Auth -> Dapatkan OWNER_UUID_PROD"]
    C --> D["4. Jalankan 00_precheck.sql di SQL Editor Prod"]
    D --> E["5. Jalankan 01_prepare_user_id.sql (Aditif)"]
    E --> F["6. Deploy Kode Baru ke Vercel (feat/supabase-auth-lite)"]
    F --> G["7. Verifikasi Login Owner di URL Produksi (/login)"]
    G --> H["8. Backup CSV Ulang Tepat Sebelum 03"]
    H --> I["9. Jalankan 02_backfill_prod.sql (dengan OWNER_UUID_PROD)"]
    I --> J["10. Jalankan 03_enable_rls.sql (Kunci RLS & Cabut Anon)"]
    J --> K{"11. Apakah Probe Menemukan Bug Zona Waktu?"}
    K -- Ya --> L["12. Jalankan 03b_fix_stats_timezone.sql"]
    K -- Tidak --> M["13. Jalankan 05_verify.sql (Validasi Akhir)"]
    L --> M
```

### Tahap 1: Persiapan Keamanan & Akun Pemilik
1. **Pencadangan Data Awal (CSV Export)**:
   - Buka Supabase Dashboard Produksi > **Table Editor** > `expenses`.
   - Klik **Export to CSV**. Simpan berkas cadangan di media penyimpanan lokal yang aman.
   - Catat metrik kontrol: Total `75` baris, akumulasi `amount` = `Rp 4.728.100`.
2. **Matikan Sign-Up Publik**:
   - Buka Supabase Dashboard Produksi > **Authentication** > **Providers** / **Settings**.
   - Nonaktifkan opsi *"Allow new users to sign up"*.
   - Tujuan: Menjamin tidak ada registrasi liar dari pihak luar selama jendela rilis.
3. **Pendaftaran Akun Owner Produksi**:
   - Di tab **Authentication > Users**, klik **Add User**.
   - Daftarkan akun pemilik dengan email dan password yang sangat kuat.
   - Salin **User UID** hasil pembuatan akun. Catat sebagai `OWNER_UUID_PROD`.

---

### Tahap 2: Persiapan Skema & Deployment Web Baru
4. **Eksekusi Precheck**:
   - Buka SQL Editor di Dashboard Produksi.
   - Jalankan [`db/migrations-draft/00_precheck.sql`](file:///d:/expense-tracker/db/migrations-draft/00_precheck.sql).
   - Pastikan tab `NOTICE` menyatakan `Precheck PASSED`. Jika terjadi galat, **STOP**.
5. **Eksekusi Indeks (`01_prepare_user_id.sql`)**:
   - Jalankan [`db/migrations-draft/01_prepare_user_id.sql`](file:///d:/expense-tracker/db/migrations-draft/01_prepare_user_id.sql).
   - Tahap ini murni aditif dan selesai seketika (< 10 ms).
6. **Himbauan Penghentian Aktivitas Aplikasi Lama**:
   - Berhenti memakai aplikasi lama dan hindari membagikan URL kepada pihak lain selama proses rilis berlangsung guna meminimalkan risiko transaksi baru masuk tanpa user ID.
7. **Deploy Kode Baru ke Hosting Produksi (Vercel)**:
   - Gabungkan (*merge*) cabang `feat/supabase-auth-lite` ke cabang utama produksi atau picu *production deployment* di dashboard Vercel.
   - Pastikan *Environment Variables* di Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) terpasang benar.
8. **Smoke Test Web Baru di URL Produksi**:
   - Buka URL produksi di jendela *incognito*: rute `/` menampilkan Demo Tracker.
   - Buka `/login`, masuk dengan email dan password owner produksi.

---

### Tahap 3: Backfill & Penguncian RLS (Jendela Transisi Kritis)
9. **Backup CSV Ulang**:
   - Tepat sebelum menjalankan pengetatan RLS, lakukan ekspor CSV sekali lagi dari dashboard produksi selagi RLS lama masih mengizinkan akses.
10. **Eksekusi Backfill Produksi (`02_backfill_prod.sql`)**:
    - Buka berkas [`db/migrations-draft/02_backfill_prod.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill_prod.sql).
    - Ganti teks `'__ISI_OWNER_UUID_PROD__'` dengan nilai riil `OWNER_UUID_PROD`.
    - Pada eksekusi pertama, gunakan `v_mode := 'first'` untuk memverifikasi baseline persis 75 baris dan Rp 4.728.100.
    - Jalankan di SQL Editor Produksi sampai muncul konfirmasi sukses (`BACKFILL PROD SUKSES`).
11. **Eksekusi Pengetatan Keamanan (`03_enable_rls.sql`)**:
    - Jalankan [`db/migrations-draft/03_enable_rls.sql`](file:///d:/expense-tracker/db/migrations-draft/03_enable_rls.sql).
    - **Pencegahan Data Tanpa User ID**: Skrip 03 memiliki pagar DO di baris awal yang memverifikasi `COUNT(*) FILTER (WHERE user_id IS NULL) = 0`.
    - Jika terdapat transaksi baru yang masuk antara langkah 10 dan 11, skrip 03 akan **otomatis membatalkan diri (RAISE EXCEPTION)**:
      `MIGRASI 03 DIBATALKAN: Ditemukan X baris dengan user_id NULL! Jalankan ulang 02_backfill_prod.sql dengan v_mode = 'rerun' tepat sebelum 03.`
    - *Solusi jika 03 gagal di pagar NULL*:
      1. Buka kembali `02_backfill_prod.sql`.
      2. Ubah variabel menjadi `v_mode := 'rerun'`.
      3. Jalankan `02_backfill_prod.sql` di SQL Editor. Mode `rerun` akan mentoleransi pertumbuhan baris (`total_before >= 75`), melaporkan penambahan baris dan nominal baru, serta mengaitkan seluruh baris baru tersebut ke owner.
      4. Segera jalankan kembali `03_enable_rls.sql`.
    - **Dampak Klien Lama**: Di detik ini, seluruh hak `anon` dicabut dan 8 policy lama dihapus. Tab browser lama yang belum memuat bundel aplikasi baru akan mendapati kueri kosong atau tertolak sampai pengguna melakukan refresh.
12. **Eksekusi Koreksi Zona Waktu (Jika Terbukti Bug)**:
    - Jika probe `05b_tz_probe.sql` di sandbox sebelumnya membuktikan adanya bug koersi zona waktu pada `get_expense_stats`:
    - Jalankan [`db/migrations-draft/03b_fix_stats_timezone.sql`](file:///d:/expense-tracker/db/migrations-draft/03b_fix_stats_timezone.sql) di SQL Editor.
13. **Verifikasi Akhir Pasca-Rilis (`05_verify.sql`)**:
    - Jalankan [`db/migrations-draft/05_verify.sql`](file:///d:/expense-tracker/db/migrations-draft/05_verify.sql).
    - Pastikan seluruh negative tests dan kueri otorisasi sukses.

---

## 3. Analisis Jendela Waktu & Dampak Pengguna
- **Durasi Eksekusi Database**: ~1 hingga 2 menit total di SQL Editor.
- **Karakteristik Downtime**: **Downtime Ringan Terkontrol (Bukan Zero-Downtime Murni)**.
  - Pengguna baru/sesi baru: Mengakses rute `/` dan langsung dilayani mode demo lokal tanpa galat.
  - Pemilik: Masuk melalui `/login` dan melihat seluruh 75 transaksi historis.
  - Sesi lama yang masih menggantung: Menampilkan data kosong hingga halaman di-refresh.

---

## 4. Kriteria Pembatalan (*Abort Criteria*) & Rencana Rollback

### Kriteria Pembatalan
Eksekusi rilis wajib **SEGERA DIBATALKAN** jika salah satu dari kondisi berikut terjadi:
1. `00_precheck.sql` memicu `RAISE EXCEPTION`.
2. `02_backfill_prod.sql` gagal mencocokkan jumlah baris atau jumlah uang.
3. `03_enable_rls.sql` gagal pada pemeriksaan integritas constraint.
4. Login owner di `/login` produksi gagal memvalidasi sesi atau terjadi galat 500 terus menerus.

### Prosedur Rollback Cepat
1. **Rollback Database**: Buka SQL Editor dan segera jalankan seluruh isi berkas:
   [`db/migrations-draft/04_rollback.sql`](file:///d:/expense-tracker/db/migrations-draft/04_rollback.sql).
   - Memulihkan 8 policy lama, mengembalikan sifat `SECURITY DEFINER`, dan membuka kembali hak baca/tulis `anon` dalam < 1 detik.
2. **Rollback Aplikasi Web**: Di dashboard Vercel, lakukan *Instant Rollback* (*Redeploy*) ke build produksi sebelumnya (`main` lama).
3. **Restorasi Data**: Jika terjadi anomali data, gunakan berkas CSV cadangan yang dibuat pada Langkah 1 atau Langkah 9.
