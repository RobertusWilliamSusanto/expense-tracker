# Kesiapan Langkah L5 (L5 Readiness Checklist)

> **Status Saat Ini**: `DRAF L5c SELESAI — MENUNGGU INTROSPEKSI TAMBAHAN & REHEARSAL SANDBOX`  
> **Kepatuhan Aturan**: Agent TIDAK mengeksekusi SQL ke database mana pun. Seluruh skrip DDL/DML migrasi telah disusun dalam bentuk draf berkas di `db/migrations-draft/` untuk dieksekusi secara manual oleh pemilik di Supabase Sandbox terlebih dahulu.

---

## 1. Status Prasyarat & Bukti Fondasi

| No | Prasyarat Wajib | Status Saat Ini | Rujukan Bukti |
| :--- | :--- | :--- | :--- |
| **1** | **Hasil Introspeksi Skema Produksi Awal** | **TERPENUHI (YA)** | Data riil dari `INTROSPECTION_JSON_PROD` dianalisis di [`docs/l5-schema-findings.md`](file:///d:/expense-tracker/docs/l5-schema-findings.md). |
| **2** | **Proyek Sandbox Supabase** | **TERPENUHI (YA)** | `SANDBOX_READY: YA`, Owner UUID Sandbox: `35404fc1-6a68-4dac-842c-72e6008ebbb9`. |
| **3** | **Skrip Migrasi Terverifikasi & Dipisahkan** | **TERPENUHI (YA)** | Berkas draft 00 s.d. 05b tersedia di [`db/migrations-draft/`](file:///d:/expense-tracker/db/migrations-draft/) (termasuk pemisahan `02_backfill_sandbox.sql` dan `02_backfill_prod.sql`). |
| **4** | **Runbook Pengujian Sandbox** | **TERPENUHI (YA)** | Panduan operasional langkah 0 s.d. (h) tersedia di [`docs/l5-sandbox-runbook.md`](file:///d:/expense-tracker/docs/l5-sandbox-runbook.md). |
| **5** | **Rencana Rilis Produksi Realistis** | **TERPENUHI (YA)** | Alur rilis *controlled minimal downtime* tersedia di [`docs/l5-release-plan.md`](file:///d:/expense-tracker/docs/l5-release-plan.md). |

---

## 2. Butir yang Masih TERBLOKIR untuk Produksi

Berikut adalah butir yang saat ini berstatus **TERBLOKIR** dan **DILARANG** dijalankan ke database produksi:

### A. Hasil Kueri Introspeksi Tambahan (`docs/l5-extra-introspection.sql`)
- **Penyebab Blokir**: Status sifat identity kolom `id` (`is_identity`), ACL sequence `expenses_id_seq`, dan ACL fungsi `get_expense_stats` belum diketahui secara pasti dari produksi.
- **Syarat Pembukaan**: Pemilik menjalankan [`docs/l5-extra-introspection.sql`](file:///d:/expense-tracker/docs/l5-extra-introspection.sql) di SQL Editor produksi dan menempelkan hasilnya ke percakapan.

### B. Hasil Uji Diagnostik Bug Zona Waktu (`05b_tz_probe.sql`)
- **Penyebab Blokir**: Perilaku fungsi `get_expense_stats` pada jam dinding dini hari (00:00 s.d. 06:59 WIB) belum dibuktikan secara empiris di sandbox.
- **Syarat Pembukaan**: Pemilik menjalankan [`db/migrations-draft/05b_tz_probe.sql`](file:///d:/expense-tracker/db/migrations-draft/05b_tz_probe.sql) di SQL Editor sandbox dan melaporkan apakah `today_total` bernilai Rp 75.000 (benar) atau Rp 50.000 (terbukti bug).

### C. Keputusan Adopsi Migrasi Korektif `03b_fix_stats_timezone.sql`
- **Penyebab Blokir**: Bergantung langsung pada hasil probe poin B di atas.
- **Syarat Pembukaan**: Jika bug terbukti, pemilik memutuskan untuk memasukkan `03b_fix_stats_timezone.sql` ke dalam rantai rilis.

### D. Uji Rehearsal Sandbox Lengkap
- **Penyebab Blokir**: Eksekusi pengujian di lingkungan replika Sandbox belum dijalankan secara menyeluruh oleh pemilik proyek.
- **Syarat Pembukaan**: Pemilik menjalankan langkah 0 sampai (h) di [`docs/l5-sandbox-runbook.md`](file:///d:/expense-tracker/docs/l5-sandbox-runbook.md) dan mengonfirmasi bahwa seluruh skrip (00, 01, 02_sandbox, 03, 05, dan 04 rollback) bekerja sukses tanpa galat.

### E. Nilai Identitas Pemilik Produksi (`OWNER_UUID_PROD`)
- **Penyebab Blokir**: Nilai `OWNER_UUID_PROD` saat ini masih berstatus `BELUM`. Akun owner belum dibuat di Supabase Auth produksi (`auth_users_count = 0`).
- **Syarat Pembukaan**: Pemilik mendaftarkan akun di dashboard Supabase produksi dan mengganti placeholder `'__ISI_OWNER_UUID_PROD__'` di [`02_backfill_prod.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill_prod.sql).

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
