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

### Langkah 0: Jalankan Introspeksi Tambahan di Produksi (Opsional tetapi Dianjurkan)
- **Aksi**: Buka **SQL Editor** di dashboard Supabase PRODUKSI. Jalankan berkas:
  [`docs/l5-extra-introspection.sql`](file:///d:/expense-tracker/docs/l5-extra-introspection.sql).
- **Tujuan**: Memastikan sifat identity kolom `id`, ACL sequence `expenses_id_seq`, dan ACL fungsi `get_expense_stats`.
- **Hasil yang Diharapkan**: Tempelkan hasil kueri ke percakapan sebelum replika dan migrasi final diputuskan.

---

### Langkah (a): Bangun Keadaan Awal Replika Produksi di Sandbox
- **Aksi**: Buka **SQL Editor** di dashboard Supabase Sandbox. Buka dan jalankan seluruh isi berkas:
  [`db/migrations-draft/sandbox_00_replica_prod.sql`](file:///d:/expense-tracker/db/migrations-draft/sandbox_00_replica_prod.sql).
- **Hasil yang Diharapkan**:
  - Script mengecek keberadaan UUID Sandbox `35404fc1-6a68-4dac-842c-72e6008ebbb9` sebagai pagar eksekusi perlindungan.
  - Script selesai tanpa galat.
  - Kueri validasi di akhir menampilkan:
    - `total_rows`: `75`
    - `null_user_id_count`: `75`
    - `total_amount`: `2123500` (terhitung persis secara programmatic dari 75 baris fiktif replika)
  - 8 policy lama terpasang, RLS aktif, dan fungsi `get_expense_stats` asli (`SECURITY DEFINER`, `v_now_wib TIMESTAMPTZ`) aktif.

---

### Langkah (b): Jalankan Precheck Skema Sandbox
- **Aksi**: Buka dan jalankan berkas [`db/migrations-draft/00_precheck.sql`](file:///d:/expense-tracker/db/migrations-draft/00_precheck.sql).
- **Hasil yang Diharapkan**:
  - Muncul tab `NOTICE`:
    `Precheck PASSED: Keadaan skema sesuai dengan baseline INTROSPECTION_JSON_PROD.`
    `Total baris saat ini: 75, Baris dengan user_id NULL: 75.`

---

### Langkah (c): Jalankan Probe Zona Waktu pada Fungsi ASLI (Titik Probe 1)
- **Aksi**: Buka dan jalankan berkas [`db/migrations-draft/05b_tz_probe.sql`](file:///d:/expense-tracker/db/migrations-draft/05b_tz_probe.sql).
- **Karakteristik**: Berjalan di dalam blok `BEGIN ... ROLLBACK` (read-only, tidak ada mutasi data tertinggal).
- **Hasil yang Diharapkan**:
  - Menampilkan informasi batas kalender Asia/Jakarta yang benar (00:00:00 WIB) vs batas teoritis jika bug ada (+14 jam = 14:00:00 WIB).
  - Menampilkan perbandingan aktual vs ekspektasi independen:
    - **Jika `today_total : MISMATCH`**: Nilai aktual sama dengan prediksi buggy (Rp 100.000, hanya T4 masuk; T2 dan T3 hilang). **HIPOTESIS BUG 14 JAM TERBUKTI**.
    - **Jika `today_total : OK`**: Nilai aktual cocok dengan ekspektasi (Rp 175.000). Fungsi asli tidak memiliki bug pergeseran.
  - **Tindakan**: Catat keluaran tab `NOTICE` ini untuk dilaporkan ke `HASIL_PROBE_WAKTU`.

---

### Langkah (d): Jalankan Migrasi RLS 01 s.d. 03 Berurutan di Sandbox

1. **Jalankan Pembuatan Index (`01_prepare_user_id.sql`)**:
   - Berkas: [`db/migrations-draft/01_prepare_user_id.sql`](file:///d:/expense-tracker/db/migrations-draft/01_prepare_user_id.sql)
   - **Hasil**: `NOTICE: MIGRASI 01 SUKSES: Indeks expenses_user_id_idx berhasil dipasang.`

2. **Jalankan Backfill Sandbox (`02_backfill_sandbox.sql`)**:
   - Berkas: [`db/migrations-draft/02_backfill_sandbox.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill_sandbox.sql)
   - **Hasil**: `NOTICE: BACKFILL SANDBOX SUKSES: Berhasil mengaitkan 75 baris ke owner UUID 35404fc1-6a68-4dac-842c-72e6008ebbb9. Sisa baris NULL = 0.`

3. **Jalankan Penegakan Keamanan & RLS (`03_enable_rls.sql`)**:
   - Berkas: [`db/migrations-draft/03_enable_rls.sql`](file:///d:/expense-tracker/db/migrations-draft/03_enable_rls.sql)
   - **Hasil**:
     - Pagar NULL memvalidasi 0 baris NULL sebelum `SET NOT NULL`.
     - Foreign Key diperbarui menjadi `ON DELETE RESTRICT`.
     - 8 policy lama dihapus; 4 policy owner-only dipasang.
     - Hak anon/PUBLIC dicabut; hak authenticated dibatasi (tanpa TRUNCATE/TRIGGER/REFERENCES).
     - Fungsi `get_expense_stats` diperbarui menjadi `SECURITY INVOKER`.
     - `Success. No rows returned.`

---

### Langkah (e): Jalankan Verifikasi Pasca-RLS (`05_verify.sql`)
- **Aksi**: Buka dan jalankan berkas [`db/migrations-draft/05_verify.sql`](file:///d:/expense-tracker/db/migrations-draft/05_verify.sql).
- **Karakteristik**: Berjalan dalam transaksi `BEGIN ... ROLLBACK` (read-only terhadap efek samping).
- **Hasil yang Diharapkan**:
  - **Bagian 1-4 (Satu Blok DO)**:
    - `OK: 1a. Kolom public.expenses.user_id berstatus NOT NULL`
    - `OK: 1b. Foreign Key expenses_user_id_fkey berstatus ON DELETE RESTRICT`
    - `OK: 1c. Index expenses_user_id_idx terpasang`
    - `OK: 1d. RLS aktif (ENABLE RLS, tanpa FORCE RLS)`
    - `OK: 2. Tepat 4 policy owner-only terpasang untuk authenticated (tanpa policy anon/public)`
    - `OK: 3a. Role anon tidak memiliki hak akses pada tabel expenses`
    - `OK: 3b. Role anon tidak memiliki hak akses pada sequence expenses_id_seq`
    - `OK: 3c. Role authenticated dibatasi (hak TRUNCATE, TRIGGER, REFERENCES berhasil dicabut)`
    - `OK: 4a. Fungsi get_expense_stats berstatus SECURITY INVOKER`
    - `OK: 4b. Role anon tidak memiliki hak eksekusi pada get_expense_stats`
  - **Bagian 5 (Simulasi Otorisasi)**:
    - `OK: 5a.1. Owner berhasil SELECT data milik sendiri (75 baris terlihat)`
    - `OK: 5a.2. INSERT owner tanpa id BERHASIL (hak sequence/identity cukup)`
    - `OK: 5a.3. INSERT dengan user_id lain DITOLAK via RLS WITH CHECK (insufficient_privilege / 42501)`
    - `OK: 5a.4. UPDATE mengubah user_id ke UUID lain DITOLAK via RLS WITH CHECK`
    - `OK: 5a.5. UPDATE baris milik UUID lain mempengaruhi 0 baris (terisolasi penuh)`
    - `OK: 5a.6. DELETE baris milik UUID lain mempengaruhi 0 baris (terisolasi penuh)`
    - `OK: 5a.7. TRUNCATE oleh role authenticated berhasil DITOLAK (insufficient_privilege)`
    - `OK: 5a.8. get_expense_stats(owner) grand_total cocok persis dengan SUM(amount) baris owner`
    - `OK: 5b. Pengguna lain melihat 0 baris transaksi milik owner`
    - `OK: 5c.1. SELECT anonim menghasilkan 0 baris`
    - `OK: 5c.2 s.d. 5c.6. Seluruh aksi anonim (INSERT, UPDATE, DELETE, TRUNCATE, EXECUTE) DITOLAK`

---

### Langkah (f): Jalankan Probe Diagnostik Ulang Pasca-03 (Titik Probe 2)
- **Aksi**: Buka dan jalankan kembali berkas [`db/migrations-draft/05b_tz_probe.sql`](file:///d:/expense-tracker/db/migrations-draft/05b_tz_probe.sql).
- **Hasil yang Diharapkan**:
  - Fungsi `get_expense_stats` kini telah berstatus `SECURITY INVOKER`.
  - Jika hipotesis bug 14 jam terbukti pada langkah (c), maka pada langkah (f) ini hasilnya **TETAP MISMATCH** karena logika waktu internal fungsi belum diubah oleh migrasi 03.
  - Hal ini memverifikasi bahwa RLS aktif dan mengisolasi baris, namun logika penentuan batas hari masih memerlukan perbaikan waktu.

---

### Langkah (g): JIKA Bug Terbukti, Terapkan 03b dan Jalankan Probe Penutup (Titik Probe 3)
- **Aksi**:
  1. Jalankan berkas [`db/migrations-draft/03b_fix_stats_timezone.sql`](file:///d:/expense-tracker/db/migrations-draft/03b_fix_stats_timezone.sql).
     - Mengubah deklarasi variabel waktu menjadi `v_now_wib TIMESTAMP;`.
  2. Jalankan kembali berkas [`db/migrations-draft/05b_tz_probe.sql`](file:///d:/expense-tracker/db/migrations-draft/05b_tz_probe.sql).
     - **Hasil yang Diharapkan**:
       - `today_total : OK (Rp 175000)`
       - `week_total  : OK`
       - `month_total : OK`
       - `grand_total : OK`
       - `KESIMPULAN: FUNGSI BEKERJA BENAR (Tidak ada pergeseran 14 jam).`
  3. Jalankan kembali berkas [`db/migrations-draft/05_verify.sql`](file:///d:/expense-tracker/db/migrations-draft/05_verify.sql) untuk memastikan seluruh otorisasi tetap aman.

---

### Langkah (h): Uji Antarmuka Web Pemilik (UI Owner)
1. Hubungkan file konfigurasi `.env.local` lokal ke URL dan Anon Key Sandbox.
2. Jalankan server lokal (`npm run dev`) lalu buka antarmuka di peramban pada `http://localhost:3000/login`.
3. Masuk menggunakan akun owner sandbox (email dan password untuk UUID `35404fc1-6a68-4dac-842c-72e6008ebbb9`).
4. **Hasil yang Diharapkan**:
   - Berhasil login ke dashboard pemilik; banner `MODE DEMO` **TIDAK MUNCUL**.
   - Menampilkan 75 daftar transaksi replika sandbox.
   - Kartu statistik (`Hari Ini`, `Minggu Ini`, `Bulan Ini`, `Total Keseluruhan`) menampilkan angka valid dan cocok persis dengan hitungan manual transaksi sandbox.
   - Uji penambahan transaksi baru, pengubahan judul/nominal, dan penghapusan transaksi berjalan sukses.

---

### Langkah (i): Uji Penolakan Akses Publik / Anonim Eksternal (REST API via Curl)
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

### Langkah (j): Uji Rollback & Pengulangan Penuh
1. Jalankan berkas [`db/migrations-draft/04_rollback.sql`](file:///d:/expense-tracker/db/migrations-draft/04_rollback.sql) di SQL Editor.
2. Jalankan kembali kueri curl anonim pada Langkah (i):
   - Kueri `GET` dengan kunci anonim kembali berhasil membaca baris (keadaan warisan pulih).
3. Jalankan kembali langkah (b) s.d. (d):
   - Semua langkah berhasil dieksekusi ulang tanpa hambatan.
   - Membuktikan skrip migrasi bersifat idempoten, teruji, dan siap dijalankan di produksi sesuai rencana rilis.
