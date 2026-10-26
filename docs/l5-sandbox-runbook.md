# Runbook Eksekusi Migrasi Sandbox (L5)

Panduan operasional bertahap bagi pemilik proyek untuk menguji seluruh rangkaian migrasi L5 di lingkungan Supabase Sandbox sebelum diterapkan ke produksi.

---

## Prasyarat Lingkungan Sandbox
1. Project Supabase Sandbox telah aktif.
2. User Owner di Sandbox telah dibuat di dashboard (**Authentication > Users**):
   - **UUID Owner Sandbox**: `35404fc1-6a68-4dac-842c-72e6008ebbb9`
   - Catat email dan password akun ini untuk pengujian antarmuka web.
3. Kredensial URL Sandbox dan Anon Key telah dicatat untuk pengujian REST API.

---

## Langkah Operasional & Hasil yang Diharapkan

### Langkah 0: Jalankan Introspeksi Tambahan di Produksi
- **Aksi**: Buka **SQL Editor** di dashboard Supabase PRODUKSI. Jalankan berkas:
  [`docs/l5-extra-introspection.sql`](file:///d:/expense-tracker/docs/l5-extra-introspection.sql).
- **Tujuan**: Memastikan sifat identity kolom `id`, ACL sequence `expenses_id_seq`, dan ACL fungsi `get_expense_stats`.
- **Hasil yang Diharapkan**: Tempelkan hasil kueri ke percakapan sebelum replika dan migrasi final diputuskan.

---

### Langkah (a): Bangun Keadaan Awal Replika Produksi di Sandbox
- **Aksi**: Buka **SQL Editor** di dashboard Supabase Sandbox. Buka dan jalankan seluruh isi berkas:
  [`db/migrations-draft/sandbox_00_replica_prod.sql`](file:///d:/expense-tracker/db/migrations-draft/sandbox_00_replica_prod.sql).
- **Hasil yang Diharapkan**:
  - Script mengecek keberadaan UUID Sandbox `35404fc1-6a68-4dac-842c-72e6008ebbb9` sebagai pagar eksekusi.
  - Script selesai tanpa galat.
  - Kueri validasi di akhir menampilkan:
    - `total_rows`: `75`
    - `null_user_id_count`: `75`
    - `total_amount`: `2123500` (terhitung persis secara programmatic dari 75 baris fiktif)
  - 8 policy lama terpasang dan RLS aktif.

---

### Langkah (b): Jalankan Migrasi 00 sampai 03 Berurutan di Sandbox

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

3. **Jalankan Backfill Data Sandbox (`02_backfill_sandbox.sql`)**:
   - Berkas: [`db/migrations-draft/02_backfill_sandbox.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill_sandbox.sql)
   - **Hasil yang Diharapkan**:
     - `NOTICE: Statistik sebelum backfill sandbox: Total = 75 baris, user_id NULL = 75 baris.`
     - `NOTICE: BACKFILL SANDBOX SUKSES: Berhasil mengaitkan 75 baris ke owner UUID 35404fc1-6a68-4dac-842c-72e6008ebbb9.`
     - `NOTICE: Statistik akhir sandbox: Total baris = 75, Sisa baris NULL = 0.`

4. **Jalankan Penegakan Keamanan & RLS (`03_enable_rls.sql`)**:
   - Berkas: [`db/migrations-draft/03_enable_rls.sql`](file:///d:/expense-tracker/db/migrations-draft/03_enable_rls.sql)
   - **Hasil yang Diharapkan**:
     - Pagar awal memverifikasi 0 baris NULL sebelum menjalankan `ALTER COLUMN user_id SET NOT NULL`.
     - 8 policy lama dihapus, RLS aktif (tanpa FORCE RLS), dan 4 policy owner dipasang.
     - `Success. No rows returned.`
   - **Catatan Akses Dashboard**:
     - Karena migrasi 03 sengaja **tidak memakai FORCE ROW LEVEL SECURITY**, kueri yang dijalankan langsung di Table Editor / SQL Editor dashboard Supabase (berjalan sebagai table owner `postgres`) tetap dapat melihat seluruh baris.
     - Bukti isolasi RLS hanya sah diuji melalui simulasi role (`authenticated` vs `anon`) via [`db/migrations-draft/05_verify.sql`](file:///d:/expense-tracker/db/migrations-draft/05_verify.sql), kueri REST API dengan anon key, atau via web browser.

5. **Jalankan Validasi Otorisasi & Negative Tests (`05_verify.sql`)**:
   - Berkas: [`db/migrations-draft/05_verify.sql`](file:///d:/expense-tracker/db/migrations-draft/05_verify.sql)
   - **Hasil yang Diharapkan**:
     - `Uji Owner (SELECT): Terlihat 75 baris transaksi.`
     - `Uji TRUNCATE authenticated: SUKSES DITOLAK (insufficient_privilege).`
     - `Uji User Lain (SELECT): Terlihat 0 baris transaksi.`
     - `Uji SELECT anon: 0 baris (Terisolasi via RLS).`
     - `Uji INSERT anon: SUKSES DITOLAK (insufficient_privilege).`
     - `Uji UPDATE anon: SUKSES DITOLAK (insufficient_privilege).`
     - `Uji DELETE anon: SUKSES DITOLAK (insufficient_privilege).`
     - `Uji TRUNCATE anon: SUKSES DITOLAK (insufficient_privilege).`
     - `Uji EXECUTE RPC anon: SUKSES DITOLAK (insufficient_privilege).`
     - `SELURUH PENGUJIAN OTORISASI & NEGATIVE TESTS PADA 05_verify.sql SUKSES!`

---

### Langkah (c): Uji Akses Publik / Anonim Eksternal (REST API via Curl)

Jalankan pengujian HTTP via terminal/curl menggunakan Kunci Anon Sandbox:

```bash
# Ganti dengan URL dan Anon Key Sandbox Anda
SANDBOX_URL="https://<project-ref>.supabase.co"
ANON_KEY="<your-sandbox-anon-key>"

# 1. Kueri Baca (GET) - Harapan: Array kosong []
curl -s -X GET "${SANDBOX_URL}/rest/v1/expenses?select=*" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}"

# 2. Upaya Tulis (POST) - Harapan: 401 Unauthorized / 42501 permission denied
curl -s -i -X POST "${SANDBOX_URL}/rest/v1/expenses" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"title": "Penyusup Anon", "amount": 99999}'

# 3. Upaya Ubah (PATCH) - Harapan: 401 Unauthorized / 42501 permission denied
curl -s -i -X PATCH "${SANDBOX_URL}/rest/v1/expenses?id=eq.1" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"title": "Defaced"}'

# 4. Upaya Hapus (DELETE) - Harapan: 401 Unauthorized / 42501 permission denied
curl -s -i -X DELETE "${SANDBOX_URL}/rest/v1/expenses?id=eq.1" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}"

# 5. Upaya Eksekusi RPC get_expense_stats - Harapan: 401 Unauthorized / permission denied
curl -s -i -X POST "${SANDBOX_URL}/rest/v1/rpc/get_expense_stats" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{}'
```

---

### Langkah (d): Uji Akses Owner Sah via Web UI

1. Jalankan aplikasi web lokal dengan menghubungkan `.env.local` ke Sandbox.
2. Akses halaman `/login`. Masukkan **EMAIL** dan **PASSWORD** akun owner sandbox (yang didaftarkan untuk UUID `35404fc1-6a68-4dac-842c-72e6008ebbb9`).
3. **Hasil yang Diharapkan**:
   - Pengguna berhasil masuk ke dashboard pemilik (Bukan Mode Demo).
   - Banner `MODE DEMO` **TIDAK MUNCUL**.
   - Daftar transaksi memuat 75 baris pengeluaran replika sandbox.
   - Kartu statistik (`Hari Ini`, `Minggu Ini`, `Bulan Ini`, `Total Keseluruhan`) menampilkan angka valid dan cocok dengan kueri manual.
4. **Uji Operasi CRUD**:
   - Tambah transaksi: Berhasil ditambahkan.
   - Edit transaksi: Berhasil diubah.
   - Hapus transaksi: Berhasil dihapus.

---

### Langkah (e): Uji Isolasi Akun (User Kedua)

1. Daftarkan user kedua di Supabase Sandbox (**Authentication > Users** > *Add User*).
2. Logout dari owner, lalu login di `/login` dengan email dan password user kedua.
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

### Langkah (g): Uji Diagnostik Bug Zona Waktu (`05b_tz_probe.sql`)

- **Aksi**: Buka SQL Editor di Sandbox. Buka dan jalankan berkas:
  [`db/migrations-draft/05b_tz_probe.sql`](file:///d:/expense-tracker/db/migrations-draft/05b_tz_probe.sql).
- **Cara Membaca Hasil**:
  - Script menyisipkan 3 transaksi fixture relatif terhadap `now()` (kemarin malam 23:59 WIB, dini hari 00:30 WIB, dan siang 12:00 WIB).
  - Script membaca output `get_expense_stats()` pada sesi bertimezone UTC:
    - **Jika `today_total = Rp 75.000`**: Fungsi asli bekerja benar. Transaksi dini hari (00:30 WIB) berhasil terhitung. **TIDAK PERLU** menjalankan `03b_fix_stats_timezone.sql`.
    - **Jika `today_total = Rp 50.000`**: **BUG TERBUKTI**. Transaksi dini hari (00:30 WIB) hilang akibat pergeseran batas +7 jam. **Tindakan**: Jalankan [`db/migrations-draft/03b_fix_stats_timezone.sql`](file:///d:/expense-tracker/db/migrations-draft/03b_fix_stats_timezone.sql) di sandbox, lalu ulangi probe untuk memastikan `today_total` pulih menjadi Rp 75.000.
  - Skrip ini diakhiri dengan `ROLLBACK` sehingga tidak ada data sampah yang tertinggal di sandbox.

---

### Langkah (h): Uji Rollback & Pengulangan

1. Jalankan [`db/migrations-draft/04_rollback.sql`](file:///d:/expense-tracker/db/migrations-draft/04_rollback.sql) di SQL Editor.
2. Jalankan kembali kueri curl anonim dari Langkah (c):
   - Kueri `GET` dengan kunci anonim kembali berhasil membaca baris (keadaan warisan pulih).
3. Jalankan kembali `00` sampai `03`:
   - Semua langkah berhasil dieksekusi ulang tanpa hambatan.
   - Membuktikan skrip migrasi bersifat idempoten dan aman diuji berkali-kali.
