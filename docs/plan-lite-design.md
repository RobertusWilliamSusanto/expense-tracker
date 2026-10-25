# Dokumen Desain Teknis: Pivot ke Plan Lite (Mode Ganda)

> **Status:** AUDIT & DESAIN (Revisi Fase A: R1–R12 Lengkap & Kebijakan Indeks P1.6)  
> **Target Cabang:** `feat/supabase-auth-lite`  
> **Prinsip Utama:** Single URL, Dual Mode (Demo Lokal vs Owner Riil), Zero Trust, Biaya Rp0 (Free Tier).

---

## 1. Ringkasan Eksekutif & Arsitektur Dual Mode (Single URL)

Aplikasi BetPay beralih dari engine autentikasi kustom mandiri ke **Supabase Auth Resmi** yang dipadukan dengan **Arsitektur Dual Mode pada Single URL**:
1. **Mode Demo (Pengunjung / Publik)**:
   - Pengunjung tanpa sesi login langsung disajikan aplikasi fungsional penuh menggunakan penyimpanan lokal (`localStorage` dan memori) dengan kunci terisolasi `betpay_demo_expenses_v1`.
   - Data demo diisi data fiktif awal (*seed*).
   - Pengunjung dapat menambah, mengedit, menghapus, melihat statistik, dan melakukan reset data demo.
   - **Nol Panggilan Jaringan**: Seluruh operasi mode demo tidak mengirimkan *request* HTTP maupun WebSocket ke Supabase, menghemat kuota dan menghilangkan celah kebocoran data.
2. **Mode Owner (Pemilik Sah)**:
   - Pemilik login menggunakan email dan password melalui Supabase Auth.
   - Pendaftaran publik dimatikan (*disabled*) di Supabase Dashboard; akun dibuat manual oleh pemilik.
   - Data riil diakses melalui Row Level Security (RLS) ketat dengan filter `auth.uid() = user_id`.
   - Data riil tidak pernah disimpan di penyimpanan browser lokal pengunjung.

---

## 2. R1: Fungsi Statistik `get_expense_stats`

### 2.1. Integritas Logika Asli
Fungsi `public.get_expense_stats()` **DILARANG ditulis ulang dari nol**. Definisi asli dan logika query dipertahankan sesuai hasil introspeksi produksi (`docs/prod-schema-introspection.sql` dan `docs/prod-schema-introspection-onepaste.sql`).

Migrasi pada Langkah L5 hanya mengubah atribut keamanan dan hak akses:
- Menjadikan fungsi beroperasi sebagai `SECURITY INVOKER` (menghormati RLS tabel `expenses` untuk user yang sedang memanggil).
- Mencabut hak `EXECUTE` dari role `anon`:
  ```sql
  REVOKE EXECUTE ON FUNCTION public.get_expense_stats() FROM anon;
  GRANT EXECUTE ON FUNCTION public.get_expense_stats() TO authenticated;
  ```

### 2.2. Bentuk Keluaran & Kompatibilitas Parser
Keluaran fungsi HARUS sesuai dengan parser `fetchExpenseStats()` pada `src/app/actions.ts`:
```typescript
interface ExpenseStats {
  today_total: number;
  this_week_total: number;
  this_month_total: number;
  grand_total: number;
}
```

### 2.3. Penanganan Timezone WIB (Konversi Ganda `AT TIME ZONE`)

> [!NOTE]
> **STATUS: HIPOTESIS TEKNIS**  
> Konversi ganda `AT TIME ZONE 'Asia/Jakarta'` di bawah ini berstatus **HIPOTESIS**. Kebenaran kebutuhan konversi ini wajib diverifikasi terhadap definisi asli fungsi `public.get_expense_stats()` dari hasil introspeksi produksi (`docs/prod-schema-introspection-onepaste.sql`). Dilarang menulis ulang fungsi SQL sebelum definisi produksi asli diperiksa.

Jika di masa depan fungsi perlu dimodifikasi, batas waktu hari/minggu/bulan dihitung dalam zona waktu WIB (`Asia/Jakarta`) dengan konversi ganda wajib.

#### Analisis Masalah Timezone:
Postgres `date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta')` menghasilkan tipe data `timestamp without time zone` (misalnya `2026-10-24 00:00:00`).  
Jika nilai tersebut langsung dibandingkan dengan kolom `created_at` yang bertipe `timestamptz`:
```sql
-- SALAH: Terjadi bug offset 7 jam!
created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta')
```
Postgres akan mengasumsikan string `2026-10-24 00:00:00` berada pada waktu server/UTC (`2026-10-24 00:00:00+00`). Akibatnya, batas hari WIB bergeser 7 jam lebih lambat (menjadi pukul 07:00 WIB).

#### Solusi Wajib:
Konversi kembali `timestamp without time zone` tersebut ke `timestamptz` dengan menambahkan ekspresi `AT TIME ZONE 'Asia/Jakarta'` kedua kalinya:
```sql
-- BENAR: Mengonversi waktu WIB kembali ke timestamptz absolut
(date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')
```

#### Contoh Kasus Batas:
Misalkan transaksi dibuat pada **24 Okt 2026 pukul 01:00 WIB** (UTC: `2026-10-23 18:00:00Z`).
- **Tanpa konversi ganda**: Batas hari dianggap `2026-10-24 00:00:00 UTC` (= `2026-10-24 07:00:00 WIB`). Transaksi jam 01:00 WIB dianggap terjadi sebelum batas hari dan **TIDAK terhitung**.
- **Dengan konversi ganda**: Batas hari dikonversi menjadi `2026-10-24 00:00:00+07` (= `2026-10-23 17:00:00 UTC`). Transaksi jam 01:00 WIB (`2026-10-23 18:00:00 UTC`) berada setelah batas hari dan **terhitung dengan benar**.

### 2.4. Prosedur Rollback
Skrip rollback DDL untuk fungsi ini wajib menyertakan DDL asli secara utuh sebagaimana yang dicetak dari hasil introspeksi produksi Query 6.

---

## 3. R2: Foreign Key & Skema Identitas Pengguna

### 3.1. Kebijakan Integritas Referensial
Kolom `user_id` pada `public.expenses` mereferensikan `auth.users(id)`:
```sql
ALTER TABLE public.expenses 
  ADD CONSTRAINT fk_expenses_user 
  FOREIGN KEY (user_id) 
  REFERENCES auth.users(id) 
  ON DELETE RESTRICT;
```
- **Alasan `ON DELETE RESTRICT` (bukan `CASCADE`)**: Mencegah penghapusan akun pemilik secara tidak sengaja menghapus seluruh catatan keuangan historis secara permanen. Database akan menolak penghapusan baris user di `auth.users` selama masih ada baris pengeluaran yang terikat.
- **Nilai Bawaan**: Kolom `user_id` memiliki nilai bawaan `DEFAULT auth.uid()`.

### 3.2. Prosedur Pemulihan Akun Pemilik
1. **Lupa Password**:
   - Pemilik melakukan reset password via dashboard Supabase:
     `Authentication -> Users -> [Klik baris user] -> Send Password Reset Email` atau `Auto Confirm / Update User Password` langsung di dashboard.
   - **DILARANG menghapus akun user** dari dashboard Supabase.
2. **Skenario Pembuatan Ulang User (Disaster Recovery)**:
   Jika akun user terpaksa dihapus dan dibuat ulang (menghasilkan UUID baru):
   ```sql
   -- Dijalankan oleh pemilik via Supabase SQL Editor
   UPDATE public.expenses 
   SET user_id = '<UUID_USER_BARU>' 
   WHERE user_id = '<UUID_USER_LAMA>';
   ```

---

## 4. R3: Middleware `@supabase/ssr` & Proteksi Multi-Lapis

### 4.1. Pola Resmi `@supabase/ssr`
Middleware pada Langkah L3 menerapkan pola resmi `@supabase/ssr` (`updateSession`):
- Membaca dan memperbarui token sesi secara aman menggunakan `createServerClient` dengan adaptor cookie (`getAll` dan `setAll`).
- Menggunakan konfigurasi `matcher` yang mengecualikan seluruh aset statis:
  ```typescript
  export const config = {
    matcher: [
      '/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
  };
  ```

### 4.2. Defense-in-Depth (Middleware Bukan Satu-Satunya Penjaga)
Middleware bertindak sebagai gerbang optimasi penyegaran token. Penegakan keamanan otentikasi wajib diterapkan di lapis berikutnya:
1. **Server Component**: Memanggil `supabase.auth.getUser()` untuk menentukan mode rendering (`owner` vs `demo`).
2. **Server Actions**: Setiap Server Action wajib memanggil `supabase.auth.getUser()` dan menolak akses jika tidak ada sesi terverifikasi.

### 4.3. Desain UX Sesi Berakhir (Session Expiration Prompt)
Jika token sesi kedaluwarsa atau penyegaran token gagal:
- **DILARANG berpindah diam-diam ke Mode Demo**.  
  *Justifikasi*: Jika pemilik sedang mencatat pengeluaran dan sesinya habis, degradasi diam-diam ke mode demo akan menyebabkan data baru tersimpan di localStorage lokal browser dan pemilik mengira datanya telah tersimpan di cloud Supabase.
- **UX Wajib**: Tampilkan modal atau dialog peringatan jelas:
  > *"Sesi Anda telah berakhir. Silakan login kembali untuk melanjutkan sinkronisasi data Anda."*  
  Menyediakan tombol interaktif untuk membuka form login kembali tanpa menghapus state formulir yang belum tersimpan jika memungkinkan.

---

## 5. R4: Penegakan Skema Nyata & Anti-Silent Bypass

Pada Langkah L5 (setelah hasil introspeksi ditempel oleh pengguna):
- Dilarang menggunakan konstruksi `ADD COLUMN IF NOT EXISTS` yang dapat secara diam-diam melewatkan pembuatan kolom jika sudah ada kolom bernama sama namun dengan tipe atau constraint yang salah.
- Gunakan blok transaksi terstruktur `DO $$ ... END $$;` di Postgres yang memvalidasi kondisi awal dan melempar kegagalan eksplisit (`RAISE EXCEPTION`):
  ```sql
  DO $$
  BEGIN
    -- Validasi keberadaan tabel
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='expenses') THEN
      RAISE EXCEPTION 'Tabel public.expenses tidak ditemukan!';
    END IF;

    -- Validasi penambahan kolom user_id
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='expenses' AND column_name='user_id') THEN
      ALTER TABLE public.expenses ADD COLUMN user_id uuid DEFAULT auth.uid() NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT;
    ELSE
      -- Jika kolom sudah ada, pastikan tipe data dan constraint benar
      IF (SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='expenses' AND column_name='user_id') <> 'uuid' THEN
        RAISE EXCEPTION 'Kolom user_id sudah ada tetapi tipenya bukan uuid!';
      END IF;
    END IF;
  END $$;
  ```

---

## 6. R5: Integritas Server Actions & Guard `getUser()`

Setiap Server Action (`createExpenseAction`, `updateExpenseAction`, `deleteExpenseAction`, `fetchExpenseStats`):
1. Menginisialisasi klien Supabase SSR server-side.
2. Memanggil penjaga otentikasi:
   ```typescript
   const { data: { user }, error } = await supabase.auth.getUser();
   if (error || !user) {
     return { ok: false, code: 'UNAUTHORIZED', message: 'Akses ditolak: sesi pemilik tidak valid.' };
   }
   ```
3. Menolak peran `anon` dengan pesan error generik tanpa membocorkan trace internal.
4. Pada operasi INSERT: `user_id` diisi secara otomatis oleh database (`DEFAULT auth.uid()`) atau secara eksplisit dari `user.id`. Keduanya akan diuji pada tes integrasi sandbox.

---

## 7. R6: Strategi Caching & Dynamic Rendering

### 7.1. Penghapusan Klaim Statis/SSG
Klaim "demo statis / SSG" dihapus. Halaman utama `/` beroperasi secara dinamis (*Dynamic Server Rendering*) karena melayani dua mode pada satu URL yang sama berdasarkan ada/tidaknya cookie otentikasi.

### 7.2. Konfigurasi Dynamic & Header Anti-Cache
Pada `src/app/page.tsx` (atau layout):
```typescript
export const dynamic = 'force-dynamic';
```
Untuk respon mode owner, header respons wajib menetapkan:
```http
Cache-Control: private, no-store, must-revalidate
Vary: Cookie
```

### 7.3. Prosedur Verifikasi dengan `curl`
Pengujian perilaku caching dapat dibuktikan dengan perintah:
```bash
# 1. Request Pengunjung (Anonim)
curl -I http://localhost:3000/
# Verifikasi: Memuat header 'Vary: Cookie'

# 2. Request Pemilik (Dengan Cookie Sesi)
curl -I -H "Cookie: sb-access-token=dummy_token" http://localhost:3000/
# Verifikasi: Memuat header 'Cache-Control: private, no-store' dan 'Vary: Cookie'
```

---

## 8. R7: Evaluasi Supabase Realtime

### 8.1. Keputusan Arsitektur: Hapus Realtime
Diputuskan bahwa fitur **Supabase Realtime DIHAPUS** dari aplikasi BetPay.
- **Justifikasi**:
  1. BetPay adalah aplikasi personal (*single-user*). Tidak ada kebutuhan kolaborasi multi-user *real-time* antar perangkat secara terus-menerus.
  2. Menghilangkan koneksi WebSocket permanen yang menghabiskan kuota Supabase Free tier (koneksi simultan dan kuota pesan).
  3. Mengurangi konsumsi baterai dan lalu lintas data pada perangkat klien.
  4. Menghilangkan potensi *attack surface* kebocoran data melalui saluran Realtime.
- **Pola Pengganti**: Menggunakan *refetch* lokal atau pemanggilan `revalidatePath('/')` sesudah mutasi data berhasil diselesaikan.

### 8.2. Penyesuaian Skema L5
Jika tabel `public.expenses` saat ini terdaftar pada publikasi `supabase_realtime`, skrip migrasi L5 mencabutnya:
```sql
ALTER PUBLICATION supabase_realtime DROP TABLE public.expenses;
```
*Catatan*: Jika suatu saat Realtime tetap dipertahankan, wajib dibuktikan di sandbox bahwa koneksi anonim menerima 0 events (termasuk payload `id` pada event `DELETE`).

---

## 9. R8: Keamanan Sesi & Penilaian Realistis Supabase Free Tier

> [!IMPORTANT]
> **STATUS: PENDING DECISION (Menunggu Keputusan Pemilik)**  
> Terdapat tiga opsi implementasi jalur login dengan trade-off arsitektur:
> - **Opsi A (Browser SDK)**: Rate limiting terisolasi per IP pengguna asli (tidak ada risiko lockout Vercel), 0 Vercel invocation, namun token tersimpan non-HttpOnly.
> - **Opsi B1 (Server Action + Default `@supabase/ssr`)**: Login via Server Action, cookie default non-HttpOnly, mempertahankan `createBrowserClient` di browser untuk pembacaan list/stats, namun proteksi XSS setara Opsi A.
> - **Opsi B2 (Server Action + Forced HttpOnly + Server Read/Write)**: Proteksi XSS tinggi via cookie `HttpOnly: true`, namun membutuhkan refaktor total `app/page.tsx` menjadi Server Component dan pemindahan pembacaan data ke server.  
> Analisis mendalam, bukti kode internal, dan perbandingan terverifikasi tercantum pada memo: [`docs/decision-login-path.md`](file:///d:/expense-tracker/docs/decision-login-path.md). Kode login tidak akan diubah sebelum keputusan pemilik ditetapkan.

### 9.1. Evaluasi Batasan Sesi Supabase Free Tier
- **Ketiadaan Idle Session Timeout Native**: Pada Supabase paket gratis (*Free Tier*), fitur *idle session timeout* bawaan server tidak tersedia (hanya didukung pada tier enterprise/custom). Token JWT akses berlaku selama 1 jam, dan refresh token dapat diperbarui secara otomatis selama berbulan-bulan.
- **Karakteristik Token Klien**: Jika otentikasi dilakukan murni melalui SDK browser (`createBrowserClient`), token disimpan pada cookie browser yang dapat diakses oleh JavaScript (bukan `HttpOnly`).
- **Mitigasi Arsitektur Melalui Server Action**:
  Direkomendasikan menggunakan alur login via Server Action yang memanfaatkan `@supabase/ssr`. Dalam pola ini, penulisan cookie sesi dilakukan di sisi server Next.js dengan atribut `HttpOnly`, `SameSite=Lax`, dan `Secure`, sehingga JavaScript di browser tidak dapat membaca atau mencuri token secara langsung (mitigasi XSS).

### 9.2. Fitur "Logout Semua Perangkat"
Aplikasi menyediakan fungsi logout global yang mencabut seluruh token sesi pengguna di server Supabase:
```typescript
await supabase.auth.signOut({ scope: 'global' });
```

### 9.3. Evaluasi Content Security Policy (CSP)
Header CSP dipertahankan dan diperketat pada `next.config.ts`:
- `connect-src 'self' https://*.supabase.co wss://*.supabase.co`
- Membatasi `script-src` dan `style-src`. Penggunaan `unsafe-eval` dihapus pada build produksi.

---

## 10. R9: Kebijakan Email & Identitas Pemilik

1. **Format Email Acak**:  
   Untuk mencegah serangan *brute force* atau *credential stuffing* berbasis tebakan nama pengguna umum, akun pemilik TIDAK boleh menggunakan awalan standar seperti `admin@...`, `owner@...`, atau `user@...`.  
   Gunakan awalan acak, misalnya: `obet-sec-8f4b2a@domain.com`.
2. **Prosedur Pemulihan**:  
   Gunakan domain email yang valid dan dapat menerima pesan, ATAU dokumentasikan prosedur reset kata sandi langsung melalui antarmuka dashboard Supabase (`Authentication -> Users`).

---

## 11. R10: Penyiapan Lingkungan Sandbox Wajib

Seluruh pengujian migrasi skema dan integrasi L3–L5 wajib dieksekusi terhadap lingkungan sandbox terisolasi:
1. Menggunakan proyek Supabase kedua gratis (`dev-sandbox`).
2. Panduan operasional lengkap, seed data fiktif, dan konfigurasi lingkungan didokumentasikan secara terpisah pada [`docs/dev-sandbox-setup.md`](file:///d:/expense-tracker/docs/dev-sandbox-setup.md).
3. Produksi tidak disentuh sampai rilis final terverifikasi lulus seluruh runbook pengujian.

---

## 12. R11: Koreksi Tabel Perbandingan & Analisis Kelemahan Tersisa

### 12.1. Koreksi Tabel Perbandingan Arsitektur
Tabel perbandingan dikoreksi: Rencana lama (Custom Auth mandiri) secara konsep juga dapat dipadukan dengan mode demo. Perbedaan sebenarnya terletak pada kompleksitas pemeliharaan dan batas tanggung jawab keamanan.

| Parameter | Plan Lama (Custom Auth Mandiri) | Plan Baru (Plan Lite: Supabase Auth Resmi) |
| :--- | :--- | :--- |
| **Tingkat Keamanan** | Tinggi (dengan audit mandiri yang berat) | **Tinggi** (diaudit dan dirawat oleh tim keamanan Supabase) |
| **Beban Kode Kripto** | Sangat besar (~1.500 baris kode custom) | **Nol** (menggunakan library resmi `@supabase/ssr`) |
| **Mode Demo Lokal** | Dapat diterapkan | **Diterapkan terisolasi (localStorage + memori)** |
| **Biaya Infrastruktur** | Rp0 | **Rp0** (Free Tier Supabase & Vercel) |
| **Ketergantungan Eksternal** | Rendah (hanya Postgres) | Menengah (bergantung pada ketersediaan Supabase Auth) |

### 12.2. Analisis Kelemahan yang Tersisa (Jujur & Transparan)
1. **Ketergantungan Eksternal**: Jika layanan Supabase Auth mengalami *outage*, pemilik tidak dapat login untuk mengelola data riil (meskipun pengunjung tetap dapat menggunakan mode demo lokal).
2. **Batasan Kuota Free Tier**: Supabase Free Tier memiliki batas 50.000 Monthly Active Users (MAU) dan 500 MB kapasitas database, serta proyek akan mengalami *pause* otomatis jika tidak ada aktivitas selama 7 hari berturut-turut.
3. **Ketiadaan Idle Timeout Native**: Sesi pemilik di perangkat publik tetap aktif selama refresh token valid, kecuali pemilik melakukan logout secara eksplisit.
4. **Ketiadaan MFA Bawaan di UI**: Tanpa implementasi alur UI TOTP kustom, otentikasi bergantung penuh pada kekuatan kata sandi pemilik. Kata sandi wajib memiliki entropi tinggi (minimal 16 karakter acak).

---

## 13. R12: Catatan Praktis, Lingkungan, & Dashboard

1. **Isolasi Cabang**: Seluruh pekerjaan dikembangkan pada cabang bersih `feat/supabase-auth-lite` yang dibuat langsung dari `main`.
2. **Daftar Berkas KEEP**:
   Berkas-berkas infrastruktur yang dipertahankan diambil secara selektif menggunakan perintah `git checkout feat/auth-hardening -- <berkas>`.
3. **Penjelasan Kegagalan Commit Pertama**:
   Kegagalan perintah `git add ... && git commit ...` sebelumnya (exit code 1) disebabkan oleh sintaksis shell Windows PowerShell 5.1 yang tidak mendukung operator `&&`. Parser PowerShell menghentikan perintah dengan galat:
   `The token '&&' is not a valid statement separator in this version.`  
   Solusi: Menggunakan tanda pemisah titik koma (`;`) atau mengeksekusi perintah pada baris terpisah.
4. **Peringatan UI Dashboard Supabase**:
   Nama menu, tombol, dan tata letak pada dashboard web Supabase dapat diperbarui sewaktu-waktu oleh penyedia layanan (*"nama menu bisa berbeda"*). Panduan operasional harus merujuk pada konsep fungsional (misalnya: menu Users pada bagian Authentication).

---

## 14. Kebijakan Indeks & Visibilitas Portofolio (P1.6)

1. **Status Indeks Saat Ini**:
   Pertahankan status `noindex` global pada seluruh aplikasi:
   - Berkas [`public/robots.txt`](file:///d:/expense-tracker/public/robots.txt) menetapkan `User-agent: * Disallow: /`.
   - Header respons HTTP menetapkan `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`.
   - Metadata layout Next.js (`src/app/layout.tsx`) menetapkan `robots: { index: false, follow: false, nocache: true }`.
2. **Akses Portofolio**:
   Mode demo pengunjung tidak diindeks oleh mesin pencari publik (Google, Bing, dll). Portofolio, evaluator, dan penguji mengakses aplikasi secara eksklusif melalui tautan langsung (*direct link*).
3. **Fleksibilitas Masa Depan**:
   Kebijakan indeks dapat dibuka kembali di kemudian hari secara bertahap setelah pengerasan otentikasi mode owner dan isolasi mode demo terbukti stabil di lingkungan produksi.
