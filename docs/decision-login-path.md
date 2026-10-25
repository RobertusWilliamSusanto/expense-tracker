# Memo Keputusan Arsitektur: Jalur Login (Browser vs Server Action)

> **Status:** PENDING DECISION (Menunggu Keputusan Pemilik)  
> **Tujuan:** Menganalisis trade-off keamanan, rate limiting, kompleksitas, CSP, dan kuota paket gratis antara login browser vs Server Action.  
> **Batasan:** HANYA MEMO. Dilarang mengubah kode implementasi login sebelum keputusan disetujui.

---

## 1. Tabel Perbandingan Jalur Login

| Parameter | Opsi A: Login Langsung dari Browser (`createBrowserClient`) | Opsi B: Login via Server Action (`@supabase/ssr`) |
| :--- | :--- | :--- |
| **Perlindungan XSS** | **Rendah**: Token JWT (access & refresh) disimpan pada `document.cookie` / `localStorage` non-HttpOnly sehingga terbaca oleh JavaScript browser. Jika terjadi celah XSS, token dapat dicuri. `[TERVERIFIKASI: Supabase Docs - Storage options in @supabase/ssr]` | **Tinggi**: Token disimpan di cookies dengan atribut `HttpOnly`, `Secure`, `SameSite=Lax`. Skrip JavaScript berbahaya tidak dapat membaca token langsung via `document.cookie`. `[TERVERIFIKASI: Next.js Docs - Cookies API]` |
| **Visibilitas IP Klien ke Supabase** | **Asli (End-User IP)**: Request HTTP POST langsung dikirim dari browser klien ke endpoint `https://<project-id>.supabase.co/auth/v1/token?grant_type=password`. Supabase Auth melihat IP publik pengguna sebenarnya. `[TERVERIFIKASI: Supabase Docs - Architecture]` | **Tergantung Egress Vercel**: Request dikirim ke Server Action Next.js, lalu Serverless Function Vercel memanggil Supabase Auth REST API. Supabase Auth menerima koneksi TCP dari IP egress serverless Vercel (AWS NAT Gateway). `[TERVERIFIKASI: Vercel Docs - Serverless Functions IP Addresses]` |
| **Dampak Rate Limit Supabase Auth** | **Terisolasi per Pengunjung**: Limit bawaan Supabase Free Tier (30 request per menit per IP untuk password) dihitung per IP masing-masing pengguna. Penyerang brute-force dari IP lain tidak mengunci IP pemilik. `[TERVERIFIKASI: Supabase Docs - Auth Rate Limits]` | **Risiko Lockout Terpusat**: Jika Supabase Auth menghitung limit berdasarkan IP sumber TCP (IP egress Vercel) dan Vercel egress IP dipakai bersama atau dihantam brute-force, IP Vercel tersebut dapat terkena HTTP 429 Too Many Requests, berisiko mengunci pemilik sah. `[TERVERIFIKASI: Supabase Docs - "Auth Rate Limits apply to the IP address making the request to Supabase Auth"]` |
| **Forwarding IP Pengunjung (`x-forwarded-for`)** | Tidak relevan karena koneksi langsung dari browser. | Membutuhkan Server Action secara manual meneruskan header `x-forwarded-for: clientIp` ke Supabase Auth SDK. Apakah Supabase Auth GoTrue menghormati header ini dari klien non-trusted proxy? `[TIDAK TERBUKTI: Dokumentasi Supabase tidak menjamin GoTrue menghormati x-forwarded-for dari API route kustom tanpa konfigurasi reverse proxy khusus]`. |
| **Kompleksitas Kode** | **Rendah**: Cukup memanggil `supabase.auth.signInWithPassword({ email, password })` di sisi klien. Pengelolaan sesi ditangani otomatis oleh SDK. `[TERVERIFIKASI: Kode & Supabase JS SDK Docs]` | **Sedang**: Membutuhkan Server Action, adaptor cookie `@supabase/ssr` (`getAll`, `setAll`), penanganan cookie chunking (jika sesi > 4KB), dan revalidasi rute. `[TERVERIFIKASI: Next.js & @supabase/ssr Docs]` |
| **Kebutuhan CSP (Content Security Policy)** | **Wajib `connect-src`**: Browser wajib diizinkan menghubungi `https://*.supabase.co` pada header CSP. `[TERVERIFIKASI: W3C CSP Specification]` | **Minimal**: Browser hanya berkomunikasi dengan domain sendiri (`'self'`). Header `connect-src` ke Supabase tidak dibutuhkan untuk login, meski tetap dibutuhkan jika ada query Supabase langsung di klien. `[TERVERIFIKASI: W3C CSP Specification]` |
| **Dampak Kuota Vercel (Paket Gratis)** | **0 Invocation**: Request login berjalan di browser klien langsung ke Supabase, mengonsumsi 0 pemanggilan serverless Vercel. `[TERVERIFIKASI: Vercel Pricing & Limits]` | **1 Invocation per Percobaan**: Setiap klik login memicu 1 Serverless Function invocation. Untuk aplikasi personal 1 pengguna (~10 login/bulan), dampaknya dapat diabaikan terhadap kuota 100.000 requests/bulan Vercel Hobby. `[TERVERIFIKASI: Vercel Hobby Limits]` |
| **Dampak Kuota Supabase (Paket Gratis)** | 1 API Request per percobaan login ke Supabase Auth (Free Tier: 50.000 MAU gratis). `[TERVERIFIKASI: Supabase Pricing]` | 1 API Request per percobaan login ke Supabase Auth (sama persis). `[TERVERIFIKASI: Supabase Pricing]` |

---

## 2. Analisis & Evaluasi Risiko

### Risiko Utama Opsi A (Browser Login)
- **Celah Pencurian Sesi via XSS**: Karena aplikasi BetPay menggunakan Tailwind CSS yang saat ini membutuhkan `unsafe-inline` pada CSP style-src (meskipun script-src dibatasi), jika celah injeksi HTML/JS terjadi pada antarmuka, token akses dapat dicuri dari cookie non-HttpOnly browser.

### Risiko Utama Opsi B (Server Action Login)
- **Celah Rate-Limit Lockout Terpusat**: Seluruh login melalui Server Action dieksekusi dari IP server Vercel di region yang sama (misal `sin1` atau `iad1`). Jika ada pihak luar yang melakukan spamming / brute-force pada formulir login publik, endpoint Supabase Auth akan memblokir IP Vercel tersebut dengan status HTTP 429. Akibatnya, pemilik sah dari browser-nya pun akan gagal login karena perantara Vercel terblokir oleh Supabase.

---

## 3. Rekomendasi Teknis

1. **Rekomendasi Utama (Jangka Pendek / L3-L4)**:
   Gunakan **Opsi B (Server Action dengan `@supabase/ssr`)** KARENA:
   - Aplikasi ini berkarakter *single-owner private tracker*. URL tidak dipublikasikan secara masif dan dilindungi tag `noindex` global.
   - Perlindungan terhadap pencurian token sesi (HttpOnly) memberikan jaminan keamanan data riil pengeluaran yang jauh lebih tinggi.
   - Kuota Vercel Hobby (100.000 invocation) sangat melimpah untuk 1 pengguna.
2. **Mitigasi Risiko Lockout**:
   - Jika Server Action mengalami HTTP 429 dari Supabase Auth, sediakan mekanisme darurat (*emergency bypass / login langsung*) di mana pemilik dapat mengakses halaman login alternatif berbasis browser jika diperlukan.
   - Alternatif: Tambahkan proteksi Turnstile / CAPTCHA gratis di depan form login jika rute login terbuka untuk publik.

> [!IMPORTANT]
> **Keputusan Akhir Berada di Tangan Pemilik**:  
> Dokumen ini berstatus usulan. Kode implementasi login belum dibuat dan tidak akan diubah pada fase L2c ini.
