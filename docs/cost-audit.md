# Audit Biaya & Batasan Paket Gratis (0 BIAYA)

> **Tujuan:** Audit kepatuhan komitmen 100% Gratis (Rp0) untuk arsitektur aplikasi BetPay (Next.js di Vercel Hobby + Supabase Free + GitHub Actions Free).  
> **Status:** AUDIT STATIK & DOKUMENTASI RESMI SELESAI. Menunggu verifikasi dashboard oleh pemilik.

---

## 1. Tabel Audit Biaya: Kode/Perintah vs Dashboard Pemilik

| Komponen / Layanan | Butir yang TERBUKTI dari Kode & Perintah Lokal | Butir yang BELUM TERBUKTI (Menunggu Verifikasi Pemilik di Dashboard) | Cara Pemilik Memeriksa di Dashboard |
| :--- | :--- | :--- | :--- |
| **Dependensi & Library Aplikasi** | **TERBUKTI**: `package.json` hanya memuat library open-source (Next.js, React, Tailwind CSS, `@supabase/ssr`, `@supabase/supabase-js`, Zod, Lucide React). Tidak ada SDK pihak ketiga berbayar (misal Stripe, SendGrid berbayar, Sentry paid, dll.). | N/A (Sepenuhnya berada di bawah kendali repositori). | Periksa `package.json` dan `package-lock.json`. |
| **Vercel Hosting (Hobby Tier)** | **TERBUKTI**: Kode tidak memanggil fitur berbayar Vercel (tidak ada Vercel Edge Config berbayar, Vercel KV/Postgres berbayar, Secure Compute, atau Static IP outbound). | **BELUM TERBUKTI**: Status paket akun Vercel pemilik (apakah benar terdaftar pada paket Hobby / Free) dan apakah ada proyek berbayar lain yang berbagi kuota tim. | Buka **Vercel Dashboard > Settings > Billing**. Pastikan plan tertera **Hobby** dan tagihan bulanan adalah **$0.00**. |
| **Supabase (Free Tier)** | **TERBUKTI**: Kode tidak mengaktifkan extension berbayar, tidak mengonsumsi Supabase Realtime (R7 telah menghapus Realtime), dan tidak memerlukan compute add-on. | **BELUM TERBUKTI**: Status organisasi/proyek Supabase pemilik (apakah benar Free tier), penggunaan disk database saat ini, status PITR, dan konfigurasi SMTP. | Buka **Supabase Dashboard > Settings > Billing & Usage**. Pastikan tier berlabel **Free** dan tidak ada add-on aktif (Compute size: Micro / Nano default). |
| **Database Storage & Row Limits** | **TERBUKTI**: Skema pengeluaran hanya memuat tabel `expenses` yang ringan (beberapa kolom primitif). `[ESTIMASI: ~100 baris]` pengeluaran personal per bulan hanya memakan beberapa kilobyte. | **BELUM TERBUKTI**: Jumlah baris riil dan ukuran disk total database produksi saat ini (apakah di bawah kuota 500 MB Supabase Free). | Buka **Supabase Dashboard > Database > Tables / Usage**. Periksa disk usage (harus jauh di bawah 500 MB). |
| **GitHub Actions (CI Runner)** | **TERBUKTI**: Alur kerja CI (`.github/workflows/ci.yml`) hanya menggunakan runner standar Ubuntu Linux (`ubuntu-latest`, multiplier 1x) dan dioptimalkan dengan batasan branch serta `cancel-in-progress`. | **BELUM TERBUKTI**: Sisa kuota menit bulanan akun GitHub pemilik (khusus jika repositori berstatus *Private*). | Buka **GitHub Settings > Billing and plans > Plans and usage**. Periksa penggunaan *Actions (included minutes)*. |

---

## 2. Klarifikasi Angka & Label Estimasi

Berikut adalah klasifikasi resmi antara klaim yang terverifikasi dokumentasi vs nilai estimasi:

1. **"~100 baris" [ESTIMASI]**:
   - Angka rata-rata transaksi pengeluaran bulanan pemilik perorangan. Bukan kuota keras sistem.
2. **"50.000 MAU" [TERVERIFIKASI DOKUMEN SUPABASE / ESTIMASI PENGGUNAAN]**:
   - Kuota resmi Supabase Free Plan mencakup hingga 50.000 Monthly Active Users (`https://supabase.com/pricing`).
   - Untuk BetPay, pengguna riil hanyalah **1 orang pemilik** (0.002% dari kuota).
3. **"500 MB" (Pemisahan Sumber Kuota)**:
   - **3a. Supabase Database Storage [TERVERIFIKASI DOKUMEN SUPABASE]**: Kuota database Supabase Free Plan mencakup **500 MB** PostgreSQL storage (`https://supabase.com/pricing`).
   - **3b. GitHub Actions Storage [TERVERIFIKASI DOKUMEN GITHUB]**: GitHub Free Plan mencakup **500 MB** penyimpanan artefak dan log Actions (`https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions`).
4. **"2.000 menit" [TERVERIFIKASI DOKUMEN GITHUB ACTIONS]**:
   - Akun GitHub Free mendapatkan kuota **2.000 menit gratis per bulan** untuk eksekusi workflow di repositori *Private* (`https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions`).
5. **"~40 detik per run" [ESTIMASI]**:
   - Estimasi rata-rata durasi eksekusi lint, unit test, dan build di GitHub-hosted runner Linux (`ubuntu-latest`).
6. **"Point-in-Time Recovery (PITR)" (Pemisahan Dokumen vs Dashboard)**:
   - **6a. Ketiadaan PITR di Paket Free [TERVERIFIKASI DOKUMEN SUPABASE]**: Dokumentasi platform Supabase (`https://supabase.com/docs/guides/platform/backups`) menyatakan PITR adalah add-on berbayar pada paket Pro/Team dan tidak tersedia pada paket Free.
   - **6b. Status PITR di Proyek Pemilik [BELUM TERBUKTI]**: Status aktual proyek pemilik apakah benar-benar tidak berlangganan Pro atau add-on PITR belum terbukti sampai diverifikasi pemilik langsung melalui Supabase Dashboard > Settings > Billing & Usage.

---

## 3. Analisis Risiko Batasan Paket Gratis (Free-Tier Risks)

### (a) Auto-Pause Project Supabase Free saat Tidak Aktif
- **Ketentuan Resmi**: Supabase secara otomatis menangguhkan (*auto-pause*) proyek pada paket Free jika tidak terdapat aktivitas kueri database selama **7 hari berturut-turut**.
- **Notifikasi**: Supabase mengirimkan email peringatan sekitar 1 minggu sebelum jeda, dan email konfirmasi saat jeda terjadi.
- **Pemulihan**: Proyek yang dijeda dapat dipulihkan (*unpause / resume*) secara gratis langsung dari Supabase Dashboard kapan saja dalam kurun waktu **1 tahun**.
- **Mitigasi**: Kunjungan mingguan pemilik atau pengeluaran rutin akan mencegah jeda otomatis.
- **Sumber Dokumentasi Resmi**: [`https://supabase.com/docs/guides/platform/pausing`](https://supabase.com/docs/guides/platform/pausing) `[TERVERIFIKASI]`.

### (b) Ketiadaan Backup Otomatis pada Supabase Free Tier
- **Ketentuan Resmi**: Proyek Supabase pada paket Free **TIDAK memiliki fitur backup harian otomatis** maupun cadangan snapshot terjadwal bawaan platform (backup harian otomatis hanya disediakan pada paket Pro dengan retensi 7 hari).
- **Rekomendasi Resmi**: Pengguna paket Free wajib melakukan pencadangan data secara manual atau terprogram secara mandiri (misal menggunakan Supabase CLI `supabase db dump` atau ekspor data ke file CSV).
- **Sumber Dokumentasi Resmi**: [`https://supabase.com/docs/guides/platform/backups`](https://supabase.com/docs/guides/platform/backups) `[TERVERIFIKASI]`.

### (c) Batasan Penggunaan Non-Komersial Vercel Hobby
- **Ketentuan Resmi**: Layanan Vercel di bawah paket Hobby secara tegas dibatasi hanya untuk penggunaan personal atau non-komersial (*"personal or non-commercial use only"*). Seluruh aktivitas komersial (memproses pembayaran, iklan AdSense, promosi afiliasi komersial) diwajibkan menggunakan paket Pro atau Enterprise.
- **Kepatuhan BetPay**: Karena BetPay adalah pelacak pengeluaran keuangan pribadi untuk pemilik tunggal tanpa proses transaksi moneter pengunjung atau monetisasi iklan, penggunaannya **100% mematuhi syarat lisensi Hobby non-komersial**.
- **Sumber Dokumentasi Resmi**: [`https://vercel.com/legal/terms`](https://vercel.com/legal/terms) & [`https://vercel.com/docs/limits/fair-use-guidelines`](https://vercel.com/docs/limits/fair-use-guidelines) `[TERVERIFIKASI]`.

### (d) Dampak Kuota Serverless & Middleware Invocations Vercel (Mode Ganda & Dynamic Rendering R6)
- **Ketentuan Resmi Vercel Hobby**:
  - Edge Middleware Invocations: **1.000.000 invocations gratis / bulan** (`https://vercel.com/docs/pricing`).
  - Serverless Function Executions: **100.000 invocations gratis / bulan** (`https://vercel.com/docs/pricing`).
- **Dampak Per Kunjungan ke Rute `/`**:
  - Karena rute `/` menggunakan evaluasi Server Component (`export const dynamic = 'force-dynamic'`) untuk menentukan mode demo vs pemilik secara dinamis berdasarkan cookie autentikasi:
    - Setiap 1 kali request ke `/` mengonsumsi:
      1. **1 Middleware Invocation** (menjalankan `src/middleware.ts` untuk sinkronisasi token dan menetapkan header anti-cache `private, no-store, must-revalidate`).
      2. **1 Serverless Function Invocation** (menjalankan Server Component `src/app/page.tsx` untuk mengevaluasi `supabase.auth.getUser()`).
- **Analisis Kebutuhan BetPay**:
  - Dengan perkiraan 1 orang pemilik + pengunjung demo wajar (misal 500-1.000 kunjungan per bulan):
    - Middleware: ~1.000 / 1.000.000 (0.10% kuota bulanan).
    - Serverless Function: ~1.000 / 100.000 (1.00% kuota bulanan).
  - Kesimpulan: Penggunaan berada jauh di bawah ambang batas gratis Vercel Hobby, biaya tetap **Rp0 (100% Gratis)**.

### (d) Kuota Menit CI GitHub Actions (Repositori Private vs Public)
- **Repositori Public**: Penggunaan GitHub Actions pada repositori publik bersifat **100% gratis tanpa batas kuota menit** pada runner standar GitHub-hosted.
- **Repositori Private**: Pengguna akun GitHub Free dibatasi kuota **2.000 menit per bulan** untuk runner Linux (1x multiplier).
- **Penghematan**: Dengan membatasi trigger CI (hanya push ke `main` dan `feat/**`, PR ke `main`), estimasi konsumsi untuk 20 push/bulan hanyalah ~15 menit dari kuota 2.000 menit (kurang dari 1%).
- **Sumber Dokumentasi Resmi**: [`https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions`](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions) `[TERVERIFIKASI]`.

---

## 4. Kesimpulan Audit Biaya

**KODE: 0 BIAYA TERBUKTI. DASHBOARD: BELUM TERBUKTI (menunggu pemilik)**
