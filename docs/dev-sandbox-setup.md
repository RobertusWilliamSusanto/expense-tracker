# Panduan Penyiapan Lingkungan Sandbox (Dev & Preview)

> **Status:** PANDUAN PENGEMBANGAN (R10)  
> **Tujuan:** Menjamin isolasi 100% lingkungan pengembangan dan staging dari database produksi.  
> **Biaya:** Rp0 (Memanfaatkan kuota proyek kedua gratis di Supabase).

---

## 1. Pembuatan Proyek Sandbox Supabase
1. Masuk ke dashboard web Supabase (`https://supabase.com/dashboard`).
2. Buat proyek baru (*New Project*) dengan nama, misalnya: `betpay-dev-sandbox`.
3. Pilih *region* terdekat (misal: `Singapore`).
4. Catat kata sandi database pada pengelola kata sandi aman Anda (jangan dibagikan ke AI atau repositori).
5. *Catatan UI*: Tata letak dan penamaan menu di dashboard Supabase dapat berubah sewaktu-waktu (*nama menu bisa berbeda*).

---

## 2. Replikasi Skema dari Introspeksi Produksi
Sebelum menguji migrasi otentikasi di sandbox:
1. Buka menu **SQL Editor** pada proyek sandbox di dashboard Supabase.
2. Terapkan DDL skema asli tabel `expenses` dan fungsi `get_expense_stats` yang diperoleh dari hasil introspeksi produksi (`docs/prod-schema-introspection.sql`).
3. Pastikan struktur tabel di sandbox identik dengan tabel produksi saat ini (termasuk tipe data dan constraint).

---

## 3. Penyemaian Data Seed Fiktif (*Fictitious Seed Data*)
Jalankan query SQL pengisian data fiktif berikut di SQL Editor sandbox untuk keperluan pengetesan:
```sql
-- Dilarang memasukkan data pribadi atau data riil pengeluaran ke sandbox!
INSERT INTO public.expenses (description, amount, category, created_at)
VALUES 
  ('Makan Siang Nasi Padang (Uji Sandbox)', 35000, 'Food', now() - interval '2 hours'),
  ('Bensin Motor (Uji Sandbox)', 50000, 'Transport', now() - interval '1 day'),
  ('Langganan Internet (Uji Sandbox)', 250000, 'Utilities', now() - interval '3 days'),
  ('Kopi Espresso (Uji Sandbox)', 25000, 'Food', now() - interval '5 days');
```

---

## 4. Pembuatan Akun Pengguna Uji (*Test User*)
1. Buka menu **Authentication** -> **Users** pada dashboard sandbox (*nama menu bisa berbeda*).
2. Buat pengguna baru secara manual (*Add User*):
   - **Email**: Gunakan format aman/acak, misalnya `tester-sandbox-01@domain.com` (atau email alias pengembang).
   - **Password**: Tetapkan kata sandi uji berkekuatan tinggi (minimal 16 karakter).
   - Pastikan opsi *Auto Confirm User?* diaktifkan agar akun dapat langsung digunakan tanpa verifikasi SMTP.
3. Catat UUID pengguna uji tersebut untuk keperluan pengujian lokal.

---

## 5. Konfigurasi Kredensial Lingkungan Lokal & Preview

### 5.1. Lingkungan Pengembangan Lokal (`.env.local`)
Ubah berkas `.env.local` pada mesin pengembang lokal agar menunjuk ke URL dan Anon Key proyek sandbox:
```bash
# Nilai riil diisi oleh pengguna secara lokal. DILARANG menempelkan nilai riil ke chat AI.
NEXT_PUBLIC_SUPABASE_URL=https://<project-id-sandbox>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...<anon-key-sandbox>
```

### 5.2. Lingkungan Vercel Preview
1. Buka dashboard proyek di Vercel -> **Settings** -> **Environment Variables**.
2. Masukkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` dengan target *scope* hanya pada **Preview** (bukan Production).
3. Dengan demikian, setiap *Pull Request* atau *branch deployment* akan terhubung secara otomatis ke database sandbox, menjaga database produksi tetap terlindungi 100%.

---

## 6. Jaminan Isolasi & Urutan Rilis Terverifikasi

### Prinsip Utama:
- **Produksi TIDAK DISENTUH** selama fase pengembangan L1, L2, L3, dan L4.
- Seluruh pengujian otomatis dan validasi antarmuka dieksekusi terhadap repositori lokal (Mode Demo) dan database sandbox (Mode Owner).

### Urutan Rilis Menuju Produksi:
1. **Langkah L1 & L2**: Abstraksi data layer dan mode demo lokal (tanpa DB).
2. **Langkah L3 & L4**: Integrasi `@supabase/ssr` dan pengujian di sandbox Supabase.
3. **Langkah L5 (Migrasi Produksi)**:
   - Pengguna melakukan export backup data `public.expenses` produksi.
   - Pengguna menjalankan migrasi skema `user_id` dan pengetatan RLS di produksi via SQL Editor.
   - Deploy cabang `feat/supabase-auth-lite` ke Vercel Production.
