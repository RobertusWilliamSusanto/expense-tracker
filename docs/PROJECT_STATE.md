# Status Proyek BetPay: Pivot ke Plan Lite (Mode Ganda)

### 1. Tujuan & Arah Arsitektur
Aplikasi pencatatan pengeluaran pribadi beralih (*pivot*) ke arsitektur **Plan Lite** dengan **Mode Ganda** pada satu URL tunggal:
- **Pengunjung / Publik (Mode Demo)**: Menjalankan demo interaktif lokal murni di browser (in-memory + localStorage khusus `betpay_demo_expenses_v1`). Tidak ada panggilan jaringan ke Supabase dan tidak menyentuh database.
- **Pemilik Sah (Mode Owner)**: Mengakses data riil di Supabase melalui login password Supabase Auth bawaan, dilindungi oleh Row Level Security (RLS) ketat (`auth.uid() = user_id`).

### 2. Keputusan Kunci
- **Model Autentikasi**: Memakai Supabase Auth resmi (email + password). Pendaftaran publik dimatikan; akun pemilik dibuat manual via dashboard.
- **Pemisahan Mode di Server**: Server Action / Server Component membaca `supabase.auth.getUser()`. Jika tidak ada sesi valid, aplikasi merender mode demo. Jika terautentikasi, merender mode owner.
- **Abstraksi Data Layer**: Seluruh operasi CRUD dan agregasi statistik dibungkus dalam antarmuka `ExpenseRepository` dengan dua implementasi: `LocalExpenseRepository` (demo) dan `SupabaseExpenseRepository` (owner).
- **Isolasi Penuh**: Data demo dan data riil tidak pernah bercampur. Data riil tidak disimpan di penyimpanan browser.

### 3. Pekerjaan yang Selesai & Dipertahankan (KEEP)
- Pengerasan keamanan web: `robots.txt` noindex, Content Security Policy (CSP), dan HTTP security headers.
- Perbaikan dependensi: Penutupan kerentanan via `zod@4.6.6`, `vitest@4.1.12`, dan override `postcss@8.5.25` (0 vulnerabilities di `npm audit`).
- Standar lingkungan: Node.js 22.x pada `.node-version` dan `package.json`.
- Otomasi CI: Workflow GitHub Actions Ubuntu Linux (`.github/workflows/ci.yml`).

### 4. Pekerjaan yang Diarsipkan (ARSIP - Tag `archive/custom-auth-v1`)
- Seluruh modul autentikasi kustom mandiri: Argon2id, TOTP, JWE Session, WebAuthn.
- Skema tabel auth kustom (`schema_auth.sql`), skrip pengujian mutasi, serta runbook sandbox mandiri.
- Berkas diarsipkan pada git tag `archive/custom-auth-v1` dan tidak dihapus dari riwayat repositori.

### 5. Batasan Keamanan & Disiplin Eksekusi
- **Cost Check**: Rp0 (100% gratis memanfaatkan kuota Vercel Hobby dan Supabase Free tier).
- **Integritas Data**: Wajib melakukan export backup data `public.expenses` sebelum menerapkan migrasi skema RLS apa pun.
- **Kerahasiaan**: DILARANG menempelkan secret/key ke jendela chat AI.
- **Fase Saat Ini**: AUDIT & DESAIN (Read-only, dilarang mengubah kode aplikasi atau mengeksekusi SQL ke database).

### 6. Langkah Berikutnya
Menunggu hasil introspeksi skema produksi dan penyiapan sandbox sebelum memulai migrasi database (L3–L5).
