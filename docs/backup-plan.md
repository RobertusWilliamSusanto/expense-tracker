# Memo Strategi Pencadangan Data 100% Gratis (Rp0 Backup Plan)

> **Status:** PENDING DECISION (Menunggu Keputusan Pemilik)  
> **Konteks:** Supabase Free Tier TIDAK menyediakan backup otomatis terjadwal (`https://supabase.com/docs/guides/platform/backups`). Memo ini merumuskan alternatif pencadangan dan ekspor 100% gratis tanpa biaya layanan berbayar.  
> **Batasan:** HANYA MEMO PERENCANAAN. Tidak ada kode implementasi backup yang dieksekusi pada fase L2d ini.

---

## 1. Perbandingan Opsi Pencadangan 100% Gratis

| Parameter | Opsi 1: Ekspor Manual via Supabase Dashboard | Opsi 2: Tombol "Export CSV" Aplikasi via Server Action | Opsi 3: Cron Mingguan Otomatis via GitHub Actions |
| :--- | :--- | :--- | :--- |
| **Mekanisme** | Pemilik membuka Supabase Dashboard > Table Editor > `expenses` > klik tombol **"Export as CSV"**. | Tombol "Ekspor CSV" di antarmuka BetPay (khusus mode owner). Memanggil Server Action yang membaca data owner, memformat CSV (RFC 4180), dan memicu download browser. | Workflow GitHub Actions terjadwal (cron) mengeksekusi script ekspor mingguan dan menyimpan file backup sebagai artefak terenkripsi. |
| **Estimasi File Berubah** | **0 File**: Fitur bawaan dashboard Supabase. | **3-4 File**: `src/app/actions.ts` (action export), `src/components/header.tsx` (tombol ekspor), `src/lib/utils/csv.ts` (helper CSV), dan unit test. | **1 File**: `.github/workflows/backup-cron.yml`. |
| **Dampak Kuota Vercel** | **0 Invocation**: Seluruh proses berjalan di server internal Supabase. | **1 Invocation per Ekspor**: Hanya berjalan saat pemilik menekan tombol download. Untuk 2-4 kali ekspor per bulan = ~4 invocations (<0.004% kuota Hobby). | **0 Invocation**: Tidak melibatkan hosting Vercel. |
| **Dampak Kuota Supabase** | 0 API quota hit (akses dashboard internal). | 1 query `select * from expenses` via PostgREST di server action. | 1 query ekspor per minggu via Management API atau REST API. |
| **Dampak Kuota GitHub** | 0 menit. | 0 menit. | ~1 menit per minggu (~4 menit/bulan dari kuota 2.000 menit akun Free). |
| **Lokasi Penyimpanan File** | Tersimpan langsung di penyimpanan lokal perangkat pemilik (folder `Downloads`). | Tersimpan langsung di penyimpanan lokal perangkat pemilik (`betpay-backup-YYYY-MM-DD.csv`). | Tersimpan sebagai GitHub Actions Artifact (retensi 90 hari) atau Git release pribadi. |
| **Proteksi Keamanan** | Terlindungi oleh autentikasi akun Supabase Dashboard. | Wajib dilindungi oleh guard Server Action `supabase.auth.getUser()`. Sanitasi CSV injection (`=`, `+`, `-`, `@`) wajib diterapkan. | Membutuhkan kredensial Supabase (`SUPABASE_SERVICE_ROLE_KEY`) disimpan pada GitHub Repository Secrets. |

---

## 2. Analisis Trade-Off & Detail Teknis

### Opsi 1: Ekspor Manual dari Dashboard Supabase (Baseline Siap Pakai)
- **Kelebihan**: Tersedia langsung saat ini tanpa membutuhkan satu baris kode pun. Nol risiko regresi pada aplikasi.
- **Kekurangan**: Membutuhkan langkah manual: pemilik harus login ke dashboard Supabase via laptop/komputer.

### Opsi 2: Tombol "Export CSV" Khusus Owner via Server Action (Rekomendasi UX)
- **Kelebihan**: Memberikan kenyamanan maksimal bagi pemilik. Dapat dilakukan langsung dari ponsel pintar saat membuka web BetPay.
- **Format File**: Menggunakan format CSV standar yang dapat langsung dibuka di Microsoft Excel, Google Sheets, atau Numbers.
- **Keamanan Data**: Server Action memverifikasi `auth.uid()` pemilik sehingga data tidak dapat diakses oleh pengunjung publik mode demo.

### Opsi 3: Backup Terjadwal via GitHub Actions Cron
- **Kelebihan**: Sepenuhnya otomatis tanpa campur tangan pemilik.
- **Kekurangan**: Menyimpan kredensial database tingkat tinggi (*service role*) di GitHub Secrets membawa *attack surface* tambahan jika repositori tidak diamankan dengan ketat.

---

## 3. Rekomendasi Teknis & Status

### Rekomendasi
1. **Jangka Pendek (Sekarang)**: Gunakan **Opsi 1** (Ekspor Manual via Dashboard) sebagai jaring pengaman awal sebelum migrasi schema produksi L5.
2. **Jangka Menengah (Fase L4/L5)**: Implementasikan **Opsi 2** (Tombol Export CSV di aplikasi via Server Action) sebagai fitur kenyamanan (*convenience feature*) khusus akun owner.

> [!IMPORTANT]
> **STATUS: PENDING DECISION (Menunggu Jawaban Pemilik)**  
> Implementasi fitur pencadangan ditangguhkan sampai pemilik memberikan keputusan atas opsi yang dipilih.
