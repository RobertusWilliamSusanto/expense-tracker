# Runbook Eksekusi Migrasi Sandbox (L5)

Panduan operasional bertahap bagi pemilik proyek untuk menguji seluruh rangkaian migrasi L5 di lingkungan Supabase Sandbox sebelum diterapkan ke produksi.

---

## Prasyarat Lingkungan Sandbox
1. Project Supabase Sandbox telah aktif.
2. User Owner di Sandbox telah dibuat di dashboard (**Authentication > Users**):
   - **UUID Owner Sandbox**: `35404fc1-6a68-4dac-842c-72e6008ebbb9`
3. Kredensial URL Sandbox dan Anon Key telah dicatat untuk pengujian REST API.

---

## Langkah Operasional & Hasil yang Diharapkan

### Langkah (a): Bangun Keadaan Awal Replika Produksi di Sandbox
- **Aksi**: Buka **SQL Editor** di dashboard Supabase Sandbox. Buka dan jalankan seluruh isi berkas:
  [`db/migrations-draft/sandbox_00_replica_prod.sql`](file:///d:/expense-tracker/db/migrations-draft/sandbox_00_replica_prod.sql).
- **Hasil yang Diharapkan**:
  - Script selesai tanpa galat (`Success. No rows returned` atau kueri validasi akhir muncul).
  - Kueri validasi di akhir menampilkan:
    - `total_rows`: `75`
    - `null_user_id_count`: `75`
    - `total_amount`: `2353000` (atau jumlah total data fiktif)
  - 8 policy lama terpasang dan RLS aktif.

---

### Langkah (b): Jalankan Migrasi 00 sampai 03 Berurutan

1. **Jalankan Precheck (`00_precheck.sql`)**:
   - Berkas: [`db/migrations-draft/00_precheck.sql`](file:///d:/expense-tracker/db/migrations-draft/00_precheck.sql)
   - **Hasil yang Diharapkan**:
     - Muncul tab `NOTICE`:
       `Precheck PASSED: Keadaan skema sesuai dengan baseline INTROSPECTION_JSON_PROD.`
       `Total baris saat ini: 75, Baris dengan user_id NULL: 75.`

2. **Jalankan Pembuatan Index (`01_prepare_user_id.sql`)**:
   - Berkas: [`db/migrations-draft/01_prepare_user_id.sql`](file:///d:/expense-tracker/db/migrations-draft/01_prepare_user_id.sql)
   - **Hasil yang Diharapkan**:
     - `NOTICE: MIGRASI 01 SUKSES: Indeks expenses_user_id_idx berhasil dipasang.`
     - Eksekusi instan (< 10 ms).

3. **Jalankan Backfill Data (`02_backfill.sql`)**:
   - Berkas: [`db/migrations-draft/02_backfill.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill.sql)
   - **Hasil yang Diharapkan**:
     - `NOTICE: Statistik sebelum backfill: Total = 75 baris, user_id NULL = 75 baris.`
     - `NOTICE: BACKFILL SUKSES: Berhasil mengaitkan 75 baris ke owner UUID 35404fc1-6a68-4dac-842c-72e6008ebbb9.`
     - `NOTICE: Statistik akhir: Total baris = 75, Sisa baris NULL = 0.`

4. **Jalankan Penegakan Keamanan & RLS (`03_enable_rls.sql`)**:
   - Berkas: [`db/migrations-draft/03_enable_rls.sql`](file:///d:/expense-tracker/db/migrations-draft/03_enable_rls.sql)
   - **Hasil yang Diharapkan**:
     - `Success. No rows returned.`
     - Menjalankan [`db/migrations-draft/05_verify.sql`](file:///d:/expense-tracker/db/migrations-draft/05_verify.sql) menghasilkan notice:
       `SELURUH PENGUJIAN OTORISASI PADA 05_verify.sql SUKSES!`

---

### Langkah (c): Uji Akses Publik / Anonim (Penutupan Celah)

Jalankan pengujian HTTP via terminal/curl menggunakan Kunci Anon Sandbox:

```bash
# Ganti dengan URL dan Anon Key Sandbox Anda
SANDBOX_URL="https://<project-ref>.supabase.co"
ANON_KEY="<your-sandbox-anon-key>"

# 1. Kueri Baca (GET)
curl -s -X GET "${SANDBOX_URL}/rest/v1/expenses?select=*" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}"
```
- **Hasil yang Diharapkan**: Mengembalikan `[]` (Array kosong) atau galat otorisasi `401 Unauthorized` / `403 Forbidden`. **Nol baris data owner terlihat.**

```bash
# 2. Upaya Tulis (POST)
curl -s -i -X POST "${SANDBOX_URL}/rest/v1/expenses" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"title": "Penyusup Anon", "amount": 99999}'
```
- **Hasil yang Diharapkan**: HTTP Status `401 Unauthorized` atau `42501 permission denied for table expenses`.

```bash
# 3. Upaya Eksekusi RPC get_expense_stats
curl -s -i -X POST "${SANDBOX_URL}/rest/v1/rpc/get_expense_stats" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{}'
```
- **Hasil yang Diharapkan**: HTTP Status `401 Unauthorized` atau pesan `permission denied for function get_expense_stats`.

---

### Langkah (d): Uji Akses Owner Sah via Web UI

1. Jalankan aplikasi web lokal dengan menghubungkan `.env.local` ke Sandbox.
2. Akses halaman `/login`. Masukkan email dan password owner sandbox (`35404fc1-6a68-4dac-842c-72e6008ebbb9`).
3. **Hasil yang Diharapkan**:
   - Pengguna berhasil masuk ke dashboard pemilik (Bukan Mode Demo).
   - Banner `MODE DEMO` **TIDAK MUNCUL**.
   - Daftar transaksi memuat 75 baris pengeluaran replika sandbox.
   - Kartu statistik (`Hari Ini`, `Minggu Ini`, `Bulan Ini`, `Total Keseluruhan`) menampilkan angka yang valid dan cocok dengan kueri manual.
4. **Uji Operasi CRUD**:
   - Tambah transaksi: Berhasil ditambahkan.
   - Edit transaksi: Berhasil diubah.
   - Hapus transaksi: Berhasil dihapus.

---

### Langkah (e): Uji Isolasi Akun (User Kedua)

1. Daftarkan user kedua di Supabase Sandbox (**Authentication > Users** > *Add User*).
2. Logout dari owner, lalu login di `/login` dengan akun user kedua.
3. **Hasil yang Diharapkan**:
   - Halaman dashboard user kedua kosong (0 transaksi).
   - Statistik menampilkan 0 di semua kategori.
   - Tambah satu transaksi baru milik user kedua ("Kopi User 2", 15000).
   - Logout dan login kembali sebagai Owner: Transaksi "Kopi User 2" **TIDAK TERLIHAT** di akun owner.

---

### Langkah (f): Uji Deteksi Token Kedaluwarsa

1. Login sebagai owner, lalu hapus atau ubah isi cookie `sb-*-auth-token` pada browser DevTools Application tab (mensimulasikan token kedaluwarsa).
2. Refresh halaman `/`.
3. **Hasil yang Diharapkan**:
   - Rute Next.js menangkap sesi tidak valid.
   - Layar pemulihan sesi eksplisit muncul: `"Sesi login Anda telah berakhir"`.
   - Tombol `"Masuk Kembali"` mengarahkan ke `/login`.
   - Aplikasi **TIDAK** terjatuh ke mode demo diam-diam (silent fallback dicegah).

---

### Langkah (g): Uji Batas Waktu Statistik WIB (Asia/Jakarta)

Di script `sandbox_00_replica_prod.sql`, terdapat dua baris fiktif batas pergantian hari:
- Baris ID 71: `2026-10-24 16:59:00 UTC` = `2026-10-24 23:59:00 WIB` (Jumlah: 50.000).
- Baris ID 72: `2026-10-24 17:01:00 UTC` = `2026-10-25 00:01:00 WIB` (Jumlah: 75.000).

- **Pengujian di SQL Editor**:
  Jalankan fungsi pada tanggal 25 Oktober 2026:
  Baris ID 72 masuk ke dalam filter `created_at >= v_today_start` (`today_total`), sedangkan Baris ID 71 hanya masuk ke `week_total` dan `month_total`.
- **Hasil yang Diharapkan**: Logika konversi ganda `AT TIME ZONE 'Asia/Jakarta'` terbukti memisahkan transaksi berdasarkan tanggal kalender WIB, bukan UTC.

---

### Langkah (h): Uji Rollback & Pengulangan

1. Jalankan [`db/migrations-draft/04_rollback.sql`](file:///d:/expense-tracker/db/migrations-draft/04_rollback.sql) di SQL Editor.
2. Jalankan kembali kueri curl anonim dari Langkah (c):
   - Kueri `GET` dengan kunci anonim kembali berhasil membaca baris (keadaan warisan pulih).
3. Jalankan kembali `00` sampai `03`:
   - Semua langkah berhasil dieksekusi ulang tanpa hambatan.
   - Membuktikan skrip migrasi bersifat idempoten dan aman diuji berkali-kali.
