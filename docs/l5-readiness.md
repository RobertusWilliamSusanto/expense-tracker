# Kesiapan Langkah L5 (L5 Readiness Checklist)

> **Status Saat Ini**: `DRAF SELESAI — EKSEKUSI SANDBOX MENUNGGU PEMILIK (READY FOR SANDBOX REHEARSAL)`  
> **Kepatuhan Aturan**: Agent TIDAK mengeksekusi SQL ke database mana pun. Seluruh skrip DDL/DML migrasi telah disusun dalam bentuk draf berkas di `db/migrations-draft/` untuk dieksekusi secara manual oleh pemilik di Supabase Sandbox terlebih dahulu.

---

## 1. Status Prasyarat & Bukti Fondasi

| No | Prasyarat Wajib | Status Saat Ini | Rujukan Bukti |
| :--- | :--- | :--- | :--- |
| **1** | **Hasil Introspeksi Skema Produksi** | **TERPENUHI (YA)** | Data riil dari `INTROSPECTION_JSON_PROD` dianalisis di [`docs/l5-schema-findings.md`](file:///d:/expense-tracker/docs/l5-schema-findings.md). |
| **2** | **Proyek Sandbox Supabase** | **TERPENUHI (YA)** | `SANDBOX_READY: YA`, Owner UUID Sandbox: `35404fc1-6a68-4dac-842c-72e6008ebbb9`. |
| **3** | **Skrip Migrasi Terverifikasi** | **TERPENUHI (YA)** | Berkas draft 00 s.d. 05 tersedia di [`db/migrations-draft/`](file:///d:/expense-tracker/db/migrations-draft/). |
| **4** | **Runbook Pengujian Sandbox** | **TERPENUHI (YA)** | Panduan operasional langkah (a) s.d. (h) tersedia di [`docs/l5-sandbox-runbook.md`](file:///d:/expense-tracker/docs/l5-sandbox-runbook.md). |
| **5** | **Rencana Rilis Produksi** | **TERPENUHI (YA)** | Alur rilis zero-downtime tersedia di [`docs/l5-release-plan.md`](file:///d:/expense-tracker/docs/l5-release-plan.md). |

---

## 2. Butir yang Masih TERBLOKIR untuk Produksi

Berikut adalah butir yang saat ini berstatus **TERBLOKIR** dan **DILARANG** dijalankan ke database produksi:

### A. Eksekusi Migrasi Database Produksi
- **Penyebab Blokir**: Pengujian migrasi di lingkungan replika Sandbox belum dijalankan dan diverifikasi langsung oleh pemilik proyek.
- **Syarat Pembukaan**: Pemilik menjalankan langkah (a) sampai (h) di [`docs/l5-sandbox-runbook.md`](file:///d:/expense-tracker/docs/l5-sandbox-runbook.md) dan mengonfirmasi bahwa seluruh skrip (00–03, 05, dan 04 rollback) bekerja sukses tanpa galat.

### B. Nilai Identitas Pemilik Produksi (`OWNER_UUID_PROD`)
- **Penyebab Blokir**: Nilai `OWNER_UUID_PROD` saat ini masih berstatus `BELUM`. Akun owner belum dibuat di Supabase Auth produksi (`auth_users_count = 0` pada JSON introspeksi).
- **Syarat Pembukaan**: Pemilik mendaftarkan akun di dashboard Supabase produksi dan menyediakan UUID owner produksi sebelum skrip [`02_backfill.sql`](file:///d:/expense-tracker/db/migrations-draft/02_backfill.sql) dapat dijalankan di produksi.

---

## 3. Daftar Keputusan Menunggu Pemilik

1. **Konfirmasi Hasil Uji Sandbox**:
   - Pemilik menjalankan runbook sandbox dan melaporkan bahwa pengujian anonim, pengujian owner, pengujian multi-user, dan pengujian batas waktu WIB sukses.
2. **Penyediaan `OWNER_UUID_PROD`**:
   - Pemilik membuat user di produksi dan mengonfirmasi UUID-nya.
3. **Persetujuan Jadwal Rilis Produksi**:
   - Pemilik menyetujui urutan rilis zero-downtime pada [`docs/l5-release-plan.md`](file:///d:/expense-tracker/docs/l5-release-plan.md) (Backup CSV -> 00/01 -> 02 -> Deploy Vercel -> 03 -> 05).
