# Kesiapan Langkah L5 (L5 Readiness Checklist)

> **Status Saat Ini**: `DRAF L5d SELESAI — MENUNGGU PROBE WAKTU, INTROSPEKSI TAMBAHAN & REHEARSAL SANDBOX`  
> **Kepatuhan Aturan**: Agent TIDAK mengeksekusi SQL ke database mana pun. Seluruh skrip DDL/DML migrasi telah disusun dalam bentuk draf berkas di `db/migrations-draft/` untuk dieksekusi secara manual oleh pemilik di Supabase Sandbox terlebih dahulu.

---

## 1. Status Prasyarat & Bukti Fondasi

| No | Prasyarat Wajib | Status Saat Ini | Rujukan Bukti |
| :--- | :--- | :--- | :--- |
| **1** | **Hasil Introspeksi Skema Produksi Awal** | **TERPENUHI (YA)** | Data riil dari `INTROSPECTION_JSON_PROD` dianalisis di [`docs/l5-schema-findings.md`](file:///d:/expense-tracker/docs/l5-schema-findings.md). |
| **2** | **Proyek Sandbox Supabase** | **TERPENUHI (YA)** | `SANDBOX_READY: YA`, Owner UUID Sandbox: `35404fc1-6a68-4dac-842c-72e6008ebbb9`. |
| **3** | **Skrip Migrasi Terverifikasi & Dipisahkan** | **TERPENUHI (YA)** | Berkas draft 00 s.d. 05b tersedia di [`db/migrations-draft/`](file:///d:/expense-tracker/db/migrations-draft/) (termasuk pemisahan `02_backfill_sandbox.sql` dan `02_backfill_prod.sql` dengan mode `first`/`rerun`). |
| **4** | **Runbook Pengujian Sandbox** | **TERPENUHI (YA)** | Panduan operasional langkah (a) s.d. (j) dengan 3 titik probe tersedia di [`docs/l5-sandbox-runbook.md`](file:///d:/expense-tracker/docs/l5-sandbox-runbook.md). |
| **5** | **Rencana Rilis Produksi Realistis** | **TERPENUHI (YA)** | Alur rilis *controlled minimal downtime* dengan penanganan gap backfill rerun tersedia di [`docs/l5-release-plan.md`](file:///d:/expense-tracker/docs/l5-release-plan.md). |

---

## 2. Butir yang Masih TERBLOKIR untuk Produksi

Berikut adalah 5 butir yang saat ini berstatus **TERBLOKIR** dan **DILARANG** dijalankan ke database produksi sampai prasyaratnya dipenuhi:

### A. Hasil Uji Diagnostik Bug Zona Waktu (`HASIL_PROBE_WAKTU`)
- **Status**: **TERBLOKIR** (Masih KOSONG).
- **Penyebab Blokir**: Perilaku fungsi `get_expense_stats` terhadap jam dinding Asia/Jakarta (apakah batas awal hari bergeser 14 jam ke 14:00 WIB atau akurat di 00:00 WIB) belum diuji secara nyata di sandbox.
- **Syarat Pembukaan**: Pemilik menjalankan [`db/migrations-draft/05b_tz_probe.sql`](file:///d:/expense-tracker/db/migrations-draft/05b_tz_probe.sql) di SQL Editor sandbox (Langkah c & f pada runbook) dan menempelkan hasil `NOTICE` ke percakapan.

### B. Keputusan Adopsi Migrasi Korektif `03b_fix_stats_timezone.sql`
- **Status**: **TERBLOKIR**.
- **Penyebab Blokir**: Keputusan menerapkan modifikasi `03b_fix_stats_timezone.sql` bergantung langsung pada pembuktian empiris probe waktu poin A di atas.
- **Syarat Pembukaan**: Jika probe membuktikan bug pergeseran 14 jam, pemilik memutuskan menyetujui penerapan `03b_fix_stats_timezone.sql` ke dalam rantai rilis.

### C. Hasil Kueri Introspeksi Tambahan (`HASIL_EXTRA_INTROSPECTION`)
- **Status**: **TERBLOKIR** (Masih KOSONG).
- **Penyebab Blokir**: Status sifat identity kolom `id` (`is_identity`), ACL sequence `expenses_id_seq`, dan ACL fungsi `get_expense_stats` belum diketahui secara pasti dari produksi. Agent dilarang menebak skema.
- **Syarat Pembukaan**: Pemilik menjalankan [`docs/l5-extra-introspection.sql`](file:///d:/expense-tracker/docs/l5-extra-introspection.sql) di SQL Editor produksi dan menempelkan hasilnya ke percakapan.

### D. Uji Rehearsal Sandbox Lengkap (Langkah a s.d. j)
- **Status**: **TERBLOKIR**.
- **Penyebab Blokir**: Eksekusi pengujian di lingkungan replika Sandbox belum dijalankan secara menyeluruh oleh pemilik proyek.
- **Syarat Pembukaan**: Pemilik menjalankan langkah (a) sampai (j) di [`docs/l5-sandbox-runbook.md`](file:///d:/expense-tracker/docs/l5-sandbox-runbook.md) dan mengonfirmasi bahwa seluruh skrip (00, 01, 02_sandbox, 03, 05, probe 05b di 3 titik, uji UI, curl negatif, dan 04 rollback) bekerja sukses tanpa galat.

### E. Nilai Identitas Pemilik Produksi (`OWNER_UUID_PROD`)
- **Status**: **TERBLOKIR**.
- **Penyebab Blokir**: Nilai `OWNER_UUID_PROD` saat ini masih berstatus `BELUM`. Akun owner belum dibuat di Supabase Auth produksi (`auth_users_count = 0`).
- **Syarat Pembukaan**: Pemilik mendaftarkan akun di dashboard Supabase produksi (**Authentication > Users**) dan mengganti placeholder `'__ISI_OWNER_UUID_PROD__'` di [`02_backfill_prod.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill_prod.sql).

---

## 3. Daftar Keputusan Menunggu Pemilik

1. **Hasil Kueri `docs/l5-extra-introspection.sql`**:
   - Pemilik menempelkan output 3 kueri introspeksi tambahan dari produksi.
2. **Hasil Eksekusi Probe `05b_tz_probe.sql` di Sandbox**:
   - Pemilik melaporkan hasil probe: apakah fungsi asli lolos atau butuh `03b_fix_stats_timezone.sql`.
3. **Penyediaan `OWNER_UUID_PROD`**:
   - Pemilik membuat user di produksi dan mengonfirmasi UUID-nya.
4. **Persetujuan Akhir Jadwal Rilis Produksi**:
   - Pemilik menyetujui jadwal eksekusi downtime ringan terkontrol pada [`docs/l5-release-plan.md`](file:///d:/expense-tracker/docs/l5-release-plan.md).
