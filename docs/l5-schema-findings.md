# Analisis Temuan Introspeksi Skema Produksi (L5)

Dokumen ini membedah data nyata skema database produksi Supabase yang diambil pada `2026-10-25T08:45:22.691408+00:00` (`INTROSPECTION_JSON_PROD`). Setiap temuan dipetakan langsung ke kunci JSON yang mendasarinya dan dibandingkan dengan asumsi kode aplikasi.

---

## 1. Ringkasan Aspek Skema Database

### A. Metadata Database (`meta`)
- **Versi PostgreSQL** (`meta.postgres_version`): `PostgreSQL 17.6 on x86_64-pc-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit`.
- **Timezone Sesi** (`meta.timezone`): `UTC`.
- **Waktu Introspeksi** (`meta.introspection_timestamp`): `2026-10-25T08:45:22.691408+00:00`.

### B. Kolom Tabel `public.expenses` (`columns`)
Berdasarkan array `columns`:
1. `id`: tipe `bigint`, `is_nullable: "NO"`, `column_default: null` (didukung oleh sequence `public.expenses_id_seq`).
   *Status Sifat Identity*: **TIDAK DIKETAHUI** dari JSON awal (apakah `GENERATED ALWAYS/BY DEFAULT AS IDENTITY` atau `DEFAULT nextval(...)`). Menunggu hasil eksekusi kueri `docs/l5-extra-introspection.sql`.
2. `created_at`: tipe `timestamp with time zone`, `is_nullable: "NO"`, `column_default: "now()"`.
3. `title`: tipe `text`, `is_nullable: "NO"`, `column_default: null`.
4. `amount`: tipe `bigint`, `is_nullable: "NO"`, `column_default: null`.
5. `user_id`: tipe `uuid`, `is_nullable: "YES"`, `column_default: "auth.uid()"`.

> [!IMPORTANT]
> **Temuan Kritis Kolom `user_id`**: Kolom `user_id` **SUDAH ADA** di database produksi. Asumsi awal bahwa migrasi perlu menambahkan kolom (`ADD COLUMN user_id`) adalah keliru. Yang diperlukan adalah:
> 1. Memasang index pada `user_id` (`01_prepare_user_id.sql`).
> 2. Mengisi (backfill) nilai `user_id` yang masih `NULL` dengan UUID owner (`02_backfill_prod.sql` untuk produksi; `02_backfill_sandbox.sql` untuk sandbox).
> 3. Mengubah kolom menjadi `NOT NULL` setelah backfill selesai (`03_enable_rls.sql`).

### C. Constraint Tabel (`constraints`)
- `expenses_pkey`: `PRIMARY KEY (id)`
- `expenses_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

> [!WARNING]
> **Kerapuhan ON DELETE CASCADE**: Constraint saat ini memakai `ON DELETE CASCADE`. Jika akun user terhapus, seluruh catatan transaksi keuangan akan terhapus permanen tanpa peringatan. Pada migrasi `03_enable_rls.sql`, constraint ini diganti menjadi `ON DELETE RESTRICT`.

### D. Status Row Level Security (`rls_status`)
- `relrowsecurity`: `true` (RLS sudah dalam posisi aktif).
- `relforcerowsecurity`: `false` (FORCE RLS tidak aktif; table owner membypass RLS).
  *Keputusan Arsitektur L5c*: FORCE RLS sengaja **TIDAK DIAKTIFKAN** agar Table Editor/SQL Editor di dashboard Supabase (berjalan sebagai role postgres) dan proses backup tetap dapat mengelola data tanpa terblokir isolasi baris.

### E. Izin Akses Tabel (`grants`)
- Role `anon` saat ini memiliki hak: `DELETE`, `INSERT`, `REFERENCES`, `SELECT`, `TRIGGER`, `TRUNCATE`, `UPDATE`.
- Role `authenticated` memiliki hak yang sama: `DELETE`, `INSERT`, `REFERENCES`, `SELECT`, `TRIGGER`, `TRUNCATE`, `UPDATE`.
- Role `postgres` dan `service_role` memiliki hak penuh.

> [!CAUTION]
> Role `anon` memegang hak `TRUNCATE` dan `DELETE` langsung pada tabel. Seluruh hak `anon` dan `PUBLIC` pada tabel dan sequence wajib dicabut (`REVOKE ALL`). Hak `TRUNCATE, TRIGGER, REFERENCES` milik role `authenticated` juga wajib dicabut sehingga hanya memiliki `SELECT, INSERT, UPDATE, DELETE`.

### F. Kebijakan Keamanan RLS (`policies`)
Terdapat 8 policy aktif di produksi:
1. `Strict isolated select` (`roles: ["authenticated"]`, `qual: "(auth.uid() = user_id)"`)
2. `Strict isolated insert` (`roles: ["authenticated"]`, `with_check: "(auth.uid() = user_id)"`)
3. `Strict isolated update` (`roles: ["authenticated"]`, `qual: "(auth.uid() = user_id)"`, `with_check: "(auth.uid() = user_id)"`)
4. `Strict isolated delete` (`roles: ["authenticated"]`, `qual: "(auth.uid() = user_id)"`)
5. `Expenses Strict Select` (`roles: ["public"]`, `qual: "((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL))"`)
6. `Expenses Strict Insert` (`roles: ["public"]`, `with_check: "((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL))"`)
7. `Expenses Strict Update` (`roles: ["public"]`, `qual: "((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL))"`)
8. `Expenses Strict Delete` (`roles: ["public"]`, `qual: "((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL))"`)

> [!CAUTION]
> **Penyebab Kebocoran Data di Produksi**: 4 policy untuk role `public` mengandung klausa `OR (auth.uid() IS NULL)`. Karena setiap request dari pengunjung anonim memiliki `auth.uid() IS NULL = TRUE`, maka siapapun tanpa login dapat membaca, menambah, mengubah, dan menghapus transaksi di produksi. Kedelapan policy ini wajib di-`DROP` total dan diganti dengan 4 policy khusus role `authenticated`.

### G. Fungsi Stored Procedure `get_expense_stats` (`function_def`, `function_privileges`)
- Nama fungsi: `public.get_expense_stats`
- Signature (`function_privileges.signature`): `get_expense_stats(uuid)` dengan default `p_user_id uuid DEFAULT NULL::uuid`.
- Sifat keamanan (`function_privileges.prosecdef`): `true` (`SECURITY DEFINER`).
- Eksekusi anonim (`function_privileges.anon_exec`): `true` (Role `anon` diizinkan mengeksekusi).
- Logika Waktu & Hipotesis Bug Koersi Zona Waktu:
  ```sql
  v_now_wib := NOW() AT TIME ZONE 'Asia/Jakarta';
  v_today_start := DATE_TRUNC('day', v_now_wib) AT TIME ZONE 'Asia/Jakarta';
  v_week_start := DATE_TRUNC('week', v_now_wib) AT TIME ZONE 'Asia/Jakarta';
  v_month_start := DATE_TRUNC('month', v_now_wib) AT TIME ZONE 'Asia/Jakarta';
  ```
  *Hipotesis Bug (Pergeseran 14 Jam, Menunggu Probe)*:
  Pada definisi asli produksi, variabel `v_now_wib` dideklarasikan sebagai `TIMESTAMPTZ`. Turunan matematis pergeseran batas waktu pada sesi database bertimezone UTC (standar Supabase):
  1. `NOW() AT TIME ZONE 'Asia/Jakarta'` menghasilkan `TIMESTAMP WITHOUT TIME ZONE` (jam dinding WIB murni).
  2. Dalam sesi UTC, penampungan ke `v_now_wib` (`TIMESTAMPTZ`) memaksa nilai tersebut dibaca sebagai waktu UTC (+7 jam dari jam dinding WIB).
  3. `DATE_TRUNC('day', v_now_wib)` memotong di batas awal hari UTC (00:00:00 UTC).
  4. `AT TIME ZONE 'Asia/Jakarta'` mengonversi 00:00:00 UTC menjadi 07:00:00 WIB (menambah +7 jam lagi tanpa zona).
  5. Ketika disimpan kembali ke variabel `v_today_start` (`TIMESTAMPTZ`), sesi UTC menganggap 07:00:00 tersebut sebagai 07:00:00 UTC (= 14:00:00 WIB).
  6. Akibatnya, batas buggy teoritis bergeser maju **14 jam (HIPOTESIS, menunggu probe)**: dari yang seharusnya 00:00:00 WIB (17:00:00 UTC hari kemarin) menjadi 14:00:00 WIB (07:00:00 UTC hari ini).
  7. Transaksi yang dicatat antara pukul 00:00:00 WIB hingga 13:59:59 WIB berpotensi **hilang dari `today_total`**.
  
  *Komparasi dengan `LocalExpenseRepository.getStats`*:
  - Pada repositori lokal TypeScript (`LocalExpenseRepository.getStats`, digunakan untuk mode demo), perhitungan statistik menggunakan batas kalender jam dinding Asia/Jakarta yang benar (mulai dari 00:00:00 WIB hari ini).
  - Jika bug 14 jam ini terbukti nyata di database melalui `05b_tz_probe.sql`, maka terdapat ketidaksesuaian angka statistik antara mode demo lokal (yang selalu benar) dan database Supabase (yang kehilangan transaksi sebelum pukul 14:00 WIB).
  - Penerapan migrasi korektif [`db/migrations-draft/03b_fix_stats_timezone.sql`](file:///d:/expense-tracker/db/migrations-draft/03b_fix_stats_timezone.sql) (yang mengubah deklarasi menjadi `v_now_wib TIMESTAMP`) akan memulihkan batas awal hari database menjadi tepat 00:00:00 WIB, menyelaraskan angka statistik UI database dengan logika `LocalExpenseRepository`. Status perbaikan ini tetap berupa draf opsional berlabel HIPOTESIS sampai pemilik menjalankan probe di sandbox.
- Filter baris:
  `WHERE (p_user_id IS NULL AND (user_id IS NULL OR user_id = auth.uid())) OR (p_user_id IS NOT NULL AND user_id = p_user_id)`

### H. Publikasi Realtime (`publications`)
- `publications`: `[]` (Kosong).
- *Kesimpulan*: Tabel `expenses` tidak terdaftar dalam publikasi realtime Supabase (`supabase_realtime`). Tidak diperlukan perintah `DROP PUBLICATION`.

### I. Trigger (`triggers`)
- `triggers`: `[]` (Kosong). Tidak ada trigger kustom.

### J. Sequence (`sequence`)
- `sequence`: `"public.expenses_id_seq"`.
- *Status Hak Akses Sequence (ACL)*: **TIDAK DIKETAHUI** dari JSON introspeksi awal. Menunggu eksekusi kueri `docs/l5-extra-introspection.sql`.

### K. Statistik Data & Pengguna Auth (`row_statistics`, `auth_users_count`)
- `total_rows`: `75` baris.
- `total_amount`: `4728100`.
- Rentang waktu transaksi: `min_created_at: 2026-08-01T10:37:22.561811+00:00` s.d. `max_created_at: 2026-10-24T03:15:36.612664+00:00`.
- `auth_users_count`: `0`.
- *Kesimpulan Backfill*: Karena belum ada akun di `auth.users`, seluruh 75 baris pengeluaran yang ada di produksi memiliki `user_id IS NULL`. Migrasi backfill wajib memetakan ke-75 baris ini ke akun owner baru sebelum RLS diperketat.

---

## 2. Perbandingan dengan Asumsi Kode Aplikasi

| Aspek | Skema Nyata Database | Asumsi Kode / Repository | Kesesuaian | Tindakan Migrasi |
| :--- | :--- | :--- | :--- | :--- |
| **Kolom `user_id`** | Sudah ada (`uuid`, nullable, default `auth.uid()`) | Mengira `user_id` belum ada (`ADD COLUMN`) | **Mismatch** | Jangan `ADD COLUMN`. Buat index, lalu backfill, lalu `SET NOT NULL`. |
| **Tipe `amount`** | `bigint` | TypeScript `number` | **Cocok** | Tidak ada perubahan tipe. |
| **Tipe `created_at`** | `timestamptz` default `now()` | ISO string / Date | **Cocok** | Tidak ada perubahan. |
| **Panggilan RPC Stats** | `get_expense_stats(p_user_id)` | `actions.ts:243` mengirim `{ p_user_id: user.id }` | **Cocok** | Pertahankan parameter `p_user_id uuid DEFAULT NULL::uuid` agar RPC tidak galat. |
| **Keamanan RPC** | `SECURITY DEFINER`, eksekusi `anon: true` | Butuh `SECURITY INVOKER`, eksekusi hanya `authenticated` | **Vulnerable** | Ubah ke `SECURITY INVOKER`, cabut hak `anon` & `PUBLIC`. |
| **Publikasi Realtime** | Kosong (`[]`) | Dokumen mencadangkan `DROP PUBLICATION` | **Beda** | Hapus perintah `DROP PUBLICATION` agar migrasi tidak error. |

---

## 3. Data yang Tidak Termuat dalam JSON Introspeksi

- **Daftar Indeks Non-Constraint**:
  Status: **TIDAK DIKETAHUI**. JSON hanya memuat constraint (`expenses_pkey` dan `expenses_user_id_fkey`). Jika pemilik ingin memeriksa apakah ada index tambahan (misal pada `created_at`), kueri berikut dapat dijalankan di SQL Editor:
  ```sql
  SELECT indexname, indexdef 
  FROM pg_indexes 
  WHERE schemaname = 'public' AND tablename = 'expenses';
  ```
- **Sifat Identity Kolom `id` & ACL Sequence/Fungsi**:
  Status: **TIDAK DIKETAHUI**. Telah disediakan skrip kueri khusus di [`docs/l5-extra-introspection.sql`](file:///d:/expense-tracker/docs/l5-extra-introspection.sql) untuk dijalankan pemilik di produksi.
