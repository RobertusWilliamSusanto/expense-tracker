# Memo Keputusan Arsitektur: Jalur Login (Opsi A vs Opsi B1 vs Opsi B2)

> **Status:** KEPUTUSAN PEMILIK DITETAPKAN = OPSI B1 (Login via Server Action, Default `@supabase/ssr` `httpOnly: false`)  
> **Tujuan:** Evaluasi komprehensif 3 opsi arsitektur login, trade-off keamanan (XSS), perilaku rate limit, dampak pada mode ganda dan L4, estimasi file yang berubah, dan kuota gratis.  
> **Batasan Keras:** Seluruh kutipan verifikasi wajib menyertakan URL resmi yang di-fetch beserta parafrase satu kalimat.

---

## 1. Tabel Evaluasi 3 Opsi Arsitektur Login

| Parameter / Dimensi | Opsi A: Login & Sesi Browser (`createBrowserClient`) | Opsi B1: Server Action + DEFAULT `@supabase/ssr` (`httpOnly: false`) [DIPILIH] | Opsi B2: Server Action + Forced `HttpOnly: true` + Server Read/Write |
| :--- | :--- | :--- | :--- |
| **Deskripsi Arsitektur** | Login dieksekusi di browser via `supabase.auth.signInWithPassword`. Token sesi dikelola oleh SDK browser di cookie non-HttpOnly. Query `list()` dan `stats` tetap dieksekusi dari browser via `createBrowserClient`. | Login dieksekusi via Server Action Next.js. Cookie sesi ditulis memakai konfigurasi DEFAULT `@supabase/ssr` (`httpOnly: false`). Token sesi dapat dibaca oleh browser via `documentCookieGetAll()`, sehingga `createBrowserClient` di browser tetap mengenali sesi untuk `list()`. | Login dieksekusi via Server Action dengan cookie dipaksa `HttpOnly: true`. Seluruh pembacaan data owner (`list`, `stats`) DIPINDAHKAN ke server (`app/page.tsx` menjadi Server Component). Browser client tidak pernah memegang token sesi. |
| **Proteksi XSS** `[TERBUKTI: node_modules/@supabase/ssr/src/utils/constants.ts:6]` | **Rendah**: Token JWT disimpan di cookie/storage non-HttpOnly. Skrip JavaScript berbahaya dapat membaca token via `document.cookie`. | **Rendah**: Berdasarkan kode internal `node_modules/@supabase/ssr/src/utils/constants.ts:6`, `DEFAULT_COOKIE_OPTIONS.httpOnly` adalah `false`. Token tetap ditulis ke `document.cookie` agar browser client dapat membaca sesi. Risiko pencurian token via XSS setara dengan Opsi A. | **Tinggi**: Cookie sesi disetel `HttpOnly: true`. JavaScript browser sama sekali tidak dapat membaca nilai token (`document.cookie` mengabaikan cookie HttpOnly sesuai RFC 6265 §4.1.2.6). Token terlindung dari pencurian skrip XSS. |
| **Perilaku Rate Limit Supabase Auth** `[TERVERIFIKASI URL]` | **Terisolasi per IP Pengguna**: Endpoint `POST /auth/v1/token?grant_type=password` dihubungi langsung dari browser klien. Rate limit token bucket Supabase (kapasitas burst default 30 request) dihitung per IP publik pengunjung. Brute-force oleh penyerang dari IP lain tidak menguras token bucket pemilik. `[TERVERIFIKASI: https://supabase.com/docs/guides/auth/rate-limits - Supabase Auth menerapkan algoritma token bucket per alamat IP dengan kapasitas burst maksimum 30 request]` | **Risiko Lockout Terpusat**: Login dipanggil melalui Server Action Vercel. Supabase Auth menerima request dari IP outbound Vercel Function (pool dinamis AWS Lambda). Jika terjadi brute-force masif pada form login melalui Server Action, IP Vercel tersebut dapat terkena HTTP 429 Too Many Requests dari Supabase. `[TERVERIFIKASI: https://vercel.com/docs/security/secure-compute#static-ips - Vercel Functions menggunakan IP outbound dinamis secara default]` | **Risiko Lockout Terpusat (Sama dengan B1)**: Endpoint login tetap dipanggil via Server Action Vercel dengan risiko HTTP 429 yang sama pada IP Vercel. Namun query data read (`list`/`stats`) menggunakan `getUser()` berbasis JWT yang sudah didapat, bukan endpoint sign-in. |
| **File yang Harus Berubah** | 1. `src/components/login-dialog.tsx` (panggil `supabase.auth.signInWithPassword` langsung)<br>2. `src/lib/repository/supabase-expense-repository.ts` (tetap)<br>3. `src/app/page.tsx` (tetap Client Component)<br>4. `src/middleware.ts` (opsional)<br>5. Test UI login | 1. `src/app/actions.ts` (action `login(formData)`)<br>2. `src/lib/supabase/server.ts` (helper `createServerClient` dengan cookies store)<br>3. `src/middleware.ts` (refresh session `updateSession`)<br>4. `src/components/login-dialog.tsx` (form action)<br>5. `src/app/page.tsx` (tetap Client Component)<br>6. Test unit server actions & middleware | 1. `src/app/page.tsx` (DIUBAH TOTAL dari Client Component menjadi Server Component async yang memanggil `getUser()` dan fetch data di server)<br>2. `src/lib/repository/supabase-expense-repository.ts` (metode `list()` di client dihapus/dinonaktifkan karena `createBrowserClient` tidak memiliki token; pembacaan beralih ke Server Action / Server Component)<br>3. `src/app/actions.ts` (action `login`, `fetchExpensesList`, mutasi via action + `revalidatePath`)<br>4. `src/lib/supabase/server.ts` (konfigurasi cookie dengan `httpOnly: true`)<br>5. `src/middleware.ts` (wajib)<br>6. `src/components/login-dialog.tsx`<br>7. Test page, repository, dan action UI |
| **Dampak ke Mode Ganda & L4** | **Sangat Mulus**: State auth ditangani langsung oleh `supabase.auth.onAuthStateChange` di klien. Jika `user === null` -> `LocalExpenseRepository` (demo). Jika `user !== null` -> `SupabaseExpenseRepository` (owner). Arsitektur L2 yang ada dapat dipertahankan 100%. | **Mulus**: Server Action menyetel cookie non-HttpOnly, halaman revalidasi, `onAuthStateChange` di browser mendeteksi token dari cookie dan beralih ke mode owner. | **Kompleks**: Keputusan mode ganda harus berpindah ke server (`app/page.tsx` Server Component). Jika server mendeteksi user login -> render server-driven owner view. Jika tidak ada user -> render client-side demo view. Transisi login/logout membutuhkan navigasi router / server revalidation penuh. |
| **Kompleksitas Implementasi** | **Rendah**: Pola standar SDK Supabase Client-Side. | **Sedang**: Membutuhkan Server Action, sinkronisasi cookie Next.js `cookies()`, dan middleware session refresh. | **Tinggi**: Memecah arsitektur `page.tsx` menjadi Server Component + Client Islands, merombak abstraksi repository untuk read server-side, serta mengelola sinkronisasi optimistik di UI. |
| **Dampak Kuota Paket Gratis** `[TERVERIFIKASI URL]` | **Paling Hemat**: 0 pemanggilan Vercel Serverless Function untuk login dan pembacaan `list()`/`stats` (langsung browser ke Supabase REST API). Hanya mutasi (create/update/delete) yang menggunakan Server Action. `[TERVERIFIKASI: https://vercel.com/docs/pricing - Vercel hanya menghitung Serverless Function invocation saat fungsi dijalankan]` | **Hemat**: 1 Vercel Function invocation per percobaan login. Pembacaan `list()` dan `stats` tetap 0 Vercel invocation (langsung dari browser). `[TERVERIFIKASI: https://vercel.com/docs/pricing - 100.000 invocations gratis per bulan pada paket Hobby]` | **Lebih Boros Invocation**: 1 invocation per login + SETIAP kali halaman `/` dimuat/di-refresh oleh pemilik, memicu 1 Serverless Function invocation Vercel untuk membaca data di server. (Namun untuk 1 pengguna, tetap jauh di bawah kuota 100.000 requests/bulan Vercel Hobby). |
| **Dampak ke Test yang Ada** | **Nol (0 test rusak)**: Semua unit test yang ada (`env-guard.test.ts`, `local-expense-repository.test.ts`, `fake-repository.test.ts`) tetap valid 100%. | **Nol (0 test rusak)**: Test yang ada tetap valid; hanya perlu menambah test untuk action login dan middleware. | **Tinggi**: Memerlukan pembaruan signifikan pada struktur pengujian integrasi UI halaman `Home` karena konversi ke async Server Component. |

---

## 2. Koreksi & Klarifikasi Temuan Penting

### 2.1. Rate Limit Supabase Auth Sign-In
- **Dihitung per apa**: Dihitung per **alamat IP (IP address)** yang melakukan permintaan ke endpoint operasi autentikasi Supabase Auth (`/auth/v1/*`).
- **Algoritma**: **Token Bucket**.
- **Angka Kuota & Satuan Waktu Sign-in Password**:
  - Endpoint Token (`/auth/v1/token`): Default **150 requests per 5 menit**, dengan kapasitas burst hingga **30 requests** per alamat IP. Batasan ini mencakup grant password, refresh token, ID token, dan PKCE.
  - Endpoint Sign-ups dan Sign-ins (`/auth/v1/signup`, `/auth/v1/recover`, `/auth/v1/otp`, `/auth/v1/user`): Default **30 requests per 5 menit**, dengan kapasitas burst hingga **30 requests** per alamat IP.
- **Satuan Waktu & Laju Pengisian Ulang (Refill Rate)**: Token diisi ulang secara kontinu pada kecepatan yang ditentukan oleh kuota rate limit yang dikonfigurasi (misal via Supabase Management API `PATCH /v1/projects/{ref}/config/auth` atau Dashboard). Jika bucket kosong, setiap permintaan yang melampaui laju pengisian ulang akan ditolak dengan kode status **`HTTP 429 Too Many Requests`**.
- **Email Rate Limit Bawaan**: Maksimum **2 email per jam** (dihitung per **Project**) untuk built-in provider pengiriman email (konfirmasi dan pemulihan password) pada Supabase Free Tier.
- **Sumber Dokumentasi Resmi & Parafrase**:
  [`https://supabase.com/docs/guides/auth/rate-limits`](https://supabase.com/docs/guides/auth/rate-limits) `[TERVERIFIKASI]`.  
  *Parafrase*: "Dokumentasi Supabase Auth menyatakan bahwa permintaan token password pada endpoint `/auth/v1/token` dibatasi default 150 request per 5 menit dengan kapasitas burst 30 request yang dihitung per alamat IP menggunakan algoritma token bucket."
- **Koreksi**: Istilah spekulatif *"NAT Gateway shared"* pada draft L2c sebelumnya dicabut karena tidak berdasar dokumen resmi. Fakta teknis yang benar adalah Vercel Serverless Function menggunakan IP egress dinamis dari AWS Lambda infrastructure.

### 2.2. Karakteristik IP Egress Vercel Functions
- **Sifat IP Outbound**: Vercel Serverless Functions **TIDAK memiliki IP outbound (egress) statis secara default**. Seluruh lalu lintas keluar berasal dari kolam IP dinamis infrastruktur cloud penyedia (AWS Lambda) di region fungsi tersebut dieksekusi.
- **Ketersediaan IP Statis**: Fitur IP Egress Statis (Dedicated/Shared NAT Gateway) hanya tersedia pada paket berbayar **Vercel Pro** dan **Enterprise** melalui fitur *Secure Compute / Static IPs*. Pada paket Vercel Hobby (Free), IP egress sepenuhnya dinamis.
- **Sumber Dokumentasi Resmi & Parafrase**:
  [`https://vercel.com/docs/security/secure-compute#static-ips`](https://vercel.com/docs/security/secure-compute#static-ips) `[TERVERIFIKASI]`.
  *Parafrase*: "Dokumentasi Vercel menyatakan Vercel Functions tidak memiliki IP outbound statis secara default, dan fitur Static IPs hanya tersedia pada paket berbayar Pro dan Enterprise."

### 2.3. Mitigasi Lockout Pemilik yang Gratis dan Terbukti
Jika pemilik terkunci akibat kesalahan memasukkan kata sandi berturut-turut atau limit IP:
1. **Reset via Supabase Dashboard (100% Gratis, Tanpa SQL)**:
   Pemilik dapat membuka **Supabase Dashboard > Authentication > Users**, memilih akun pemilik, lalu memilih opsi **"Send password recovery"** atau mengedit kata sandi secara langsung melalui antarmuka web dashboard. Tindakan ini sepenuhnya gratis dan langsung memulihkan akses tanpa menyentuh tabel via SQL.
2. **Pemulihan Otomatis Token Bucket**:
   Karena rate limit berbasis *token bucket*, pemilik cukup menunggu jeda waktu singkat (*idle time*) hingga token terisi kembali secara otomatis, tanpa memerlukan intervensi manual.
3. **Akses Dashboard Independen dari Vercel**:
   Dashboard Supabase diakses langsung via browser pemilik, sehingga pemblokiran IP egress Vercel (jika terjadi) sama sekali tidak mempengaruhi kemampuan pemilik mengelola akun di dashboard Supabase.
- **Sumber Dokumentasi Resmi & Parafrase**:
  [`https://supabase.com/docs/guides/auth/users`](https://supabase.com/docs/guides/auth/users) `[TERVERIFIKASI]`.
  *Parafrase*: "Dokumentasi resmi Supabase menyatakan bahwa administrator proyek dapat mengelola pengguna, menghapus, atau memicu alur reset password secara langsung melalui antarmuka Supabase Dashboard pada menu Authentication > Users."

---

## 3. Rekomendasi Teknis & Status

### Rekomendasi: Opsi B1 (atau Opsi A jika Pemilik Mengutamakan Kesederhanaan)
- **Mengapa B1 Direkomendasikan sebagai Jalan Tengah**:
  - Menyediakan titik kendali Server Action di mana validasi, logging audit, atau proteksi tambahan (misal Turnstile) dapat dipasang di masa depan.
  - Mempertahankan arsitektur Client Component dan `createBrowserClient` yang sudah matang di L2 tanpa merombak `page.tsx` dan `SupabaseExpenseRepository`.
  - Bebas dari kompleksitas refactoring Server Component masif yang dituntut oleh Opsi B2.
- **Mengapa Opsi A adalah Alternatif Sangat Kuat**:
  - Memberikan perlindungan alami terhadap risiko lockout Vercel (karena rate limit dihitung per IP browser pemilik).
  - 0 Vercel invocation untuk login dan read.
  - Kode paling ringkas dan paling sedikit potensi bug.
- **Catatan tentang Opsi B2**:
  - Meskipun Opsi B2 memberikan proteksi XSS murni (`HttpOnly: true`), tingkat kerumitan refaktor sangat tinggi untuk aplikasi personal *single-owner*. Jika pemilik menghendaki proteksi XSS absolut, Opsi B2 adalah satu-satunya jalur yang memenuhi syarat tersebut.

> [!IMPORTANT]
> **STATUS: KEPUTUSAN DISETUJUI = OPSI B1**  
> Pemilik telah menetapkan Opsi B1 (Login via Server Action dengan konfigurasi default `@supabase/ssr`, `httpOnly: false`, dan pembacaan `list()` via `createBrowserClient`) untuk diimplementasikan pada Langkah L3a.
