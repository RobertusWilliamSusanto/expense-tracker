# Memo Keputusan Arsitektur: Content Security Policy (CSP)

> **Status**: `DISETUJUI PEMILIK` (Tetap Report-Only sampai setelah L5)  
> **Konteks**: Evaluasi status CSP saat ini (`Content-Security-Policy-Report-Only` dengan `'unsafe-inline'`) dan opsi penegakan ke depan sehubungan dengan keputusan jalur login B1 (`httpOnly: false`). Tidak ada perubahan perilaku kode pada fase ini.

---

## 1. Analisis Kondisi CSP Saat Ini

Saat ini, header CSP dikonfigurasi pada [`next.config.ts`](file:///d:/expense-tracker/next.config.ts) sebagai berikut:
```typescript
{
  key: "Content-Security-Policy-Report-Only",
  value: [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ")
}
```

### A. Apa yang Dilindungi Kondisi Sekarang?
- **Tidak ada pemblokiran aktif**: Karena menggunakan mode `Report-Only`, browser hanya mencatat peringatan pelanggaran ke console pengembang tanpa menghentikan eksekusi skrip atau koneksi jaringan apa pun.
- **Ketiadaan Pengumpulan Laporan**: Konfigurasi header di `next.config.ts` **tidak memuat** direktif `report-uri` maupun `report-to`. Akibatnya, laporan pelanggaran tidak pernah dikirim atau dikumpulkan oleh endpoint server mana pun (hanya muncul di console browser lokal jika DevTools dibuka). Kondisi saat ini secara efektif sama dengan **tanpa penegakan aktif (zero enforcement)**.
- **Nilai Protektif Parsial**: Berfungsi terbatas sebagai instrumen inspeksi manual di console browser saat tahap pengembangan.

### B. Apa yang TIDAK Dilindungi Kondisi Sekarang?
- **Eksekusi Skrip Berbahaya (XSS)**: Penggunaan direktif `'unsafe-inline'` pada `script-src` membolehkan eksekusi skrip inline sembarangan. Jika penyerang berhasil menyuntikkan payload skrip ke DOM (Reflected atau Stored XSS), browser akan mengeksekusinya tanpa hambatan.
- **Pencurian Token Sesi**: Penyerang dapat membaca `document.cookie` untuk mengekstraksi token autentikasi pemilik.

---

## 2. Evaluasi Opsi Penegakan CSP

| Parameter | Opsi 1: Status Quo (`Report-Only` + `'unsafe-inline'`) | Opsi 2: Enforce Standar (`Content-Security-Policy` + `'unsafe-inline'`) | Opsi 3: Strict CSP dengan Cryptographic Nonce (`'nonce-{random}'`) |
| :--- | :--- | :--- | :--- |
| **Deskripsi** | Tetap mode report-only seperti saat ini. | Mengubah nama header menjadi `Content-Security-Policy` aktif tanpa mengubah direktif. | Menghasilkan token nonce acak per request di middleware dan meneruskannya ke script Next.js. |
| **Tingkat Perlindungan XSS** | **Nol (0)**: Tidak ada pemblokiran. | **Rendah**: Membatasi domain luar pada `connect-src` dan `object-src`, tetapi inline script tetap dieksekusi. | **Sangat Tinggi**: Memblokir seluruh inline script yang tidak memiliki atribut `nonce` valid. |
| **Kompleksitas Implementasi** | **Nol (0)**: Tidak ada kode baru. | **Sangat Rendah**: Hanya mengganti key header di `next.config.ts`. | **Tinggi**: Membutuhkan pembuatan nonce di `middleware.ts`, propagasi via header request, dan integrasi ke layout/script Next.js. |
| **Dampak ke Next.js & Turbopack** | **Nol (0)**: Tidak ada dampak. | **Nol (0)**: Kompatibel penuh. | **Perlu Uji Hati-Hati**: Turbopack dev/build script hidrasi harus dipastikan menerima atribut nonce tanpa *hydration mismatch*. |
| **Dampak Caching & Dynamic Rendering** | **Nol (0)**. | **Nol (0)**. | **Wajib Dinamis**: Karena setiap respons membutuhkan nonce acak baru, halaman tidak dapat di-cache statis di CDN (selaras dengan `force-dynamic` di R6). |
| **Biaya (Cost Check)** | **Rp0 (Gratis)**. | **Rp0 (Gratis)**. | **Rp0 (Gratis)**: Menggunakan modul bawaan `node:crypto`. |

---

## 3. Hubungan dengan Jalur Login B1 (`httpOnly: false`)

1. **Trade-Off B1**:  
   Keputusan memilih Opsi B1 menetapkan bahwa cookie autentikasi Supabase sengaja dibiarkan berstatus non-HttpOnly agar library klien SDK (`createBrowserClient`) dapat membaca sesi dari `document.cookie`.
2. **Kebutuhan Pertahanan Berlapis (Defense-in-Depth)**:  
   Karena cookie tidak dilindungi oleh flag `HttpOnly`, benteng pertahanan utama terhadap pencurian token JWT berpindah ke lapis aplikasi (kebijakan sanitasi input dan mitigasi XSS).
3. **Peran Strict CSP (Opsi 3)**:  
   Penerapan Opsi 3 (Strict CSP with Nonce) di masa mendatang merupakan kompensasi arsitektural paling efektif untuk menetralkan risiko cookie non-HttpOnly, karena secara fundamental mencegah eksekusi skrip injeksi pihak ketiga.

---

## 4. Rekomendasi & Status Keputusan

- **Keputusan Pemilik**:  
  CSP **tetap berstatus Report-Only** sampai setelah Langkah L5 (migrasi skema dan RLS) selesai secara penuh.
- **Rencana Tindak Lanjut Pasca-L5**:  
  Setelah seluruh fungsionalitas CRUD dan otentikasi di sandbox dan produksi terbukti stabil, jadwalkan evaluasi transisi ke Opsi 3 (Strict CSP dengan Nonce) untuk memberikan pertahanan berlapis terhadap token cookie non-HttpOnly.
- **Status Saat Ini**: `DISETUJUI PEMILIK` (Report-Only dipertahankan hingga pasca-L5).
