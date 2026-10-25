-- ============================================================================
-- PERINGATAN KERAS: BERKAS INI HANYA UNTUK SUPABASE SANDBOX!
-- DILARANG KERAS MENJALANKAN BERKAS INI DI DATABASE PRODUKSI KARENA BERKAS
-- INI AKAN MERESET DAN MENIMPA TABEL 'expenses' DENGAN DATA FIKTIF REPLIKA.
-- ============================================================================
-- Sumber Introspeksi: INTROSPECTION_JSON_PROD (2026-10-25T08:45:22.691408+00:00)
-- Tujuan: Membangun keadaan replika produksi awal di sandbox sebelum migrasi L5.

BEGIN;

-- 1. Bersihkan objek lama (khusus Sandbox)
DROP TABLE IF EXISTS public.expenses CASCADE;
DROP FUNCTION IF EXISTS public.get_expense_stats(uuid);
DROP SEQUENCE IF EXISTS public.expenses_id_seq CASCADE;

-- 2. Buat sequence
CREATE SEQUENCE public.expenses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- 3. Buat tabel public.expenses (keadaan awal produksi)
CREATE TABLE public.expenses (
    id bigint DEFAULT nextval('public.expenses_id_seq'::regclass) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    title text NOT NULL,
    amount bigint NOT NULL,
    user_id uuid DEFAULT auth.uid()
);

ALTER SEQUENCE public.expenses_id_seq OWNED BY public.expenses.id;

-- 4. Pasang constraint (PK & FK ON DELETE CASCADE asli produksi)
ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- 5. Aktifkan RLS awal (relrowsecurity = true, relforcerowsecurity = false)
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- 6. Pasang grants awal produksi (termasuk hak penuh ke anon)
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO postgres;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO service_role;

GRANT ALL ON SEQUENCE public.expenses_id_seq TO anon;
GRANT ALL ON SEQUENCE public.expenses_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.expenses_id_seq TO postgres;
GRANT ALL ON SEQUENCE public.expenses_id_seq TO service_role;

-- 7. Pasang 8 policy asli produksi
CREATE POLICY "Strict isolated select" ON public.expenses
    FOR SELECT TO authenticated
    USING ((auth.uid() = user_id));

CREATE POLICY "Strict isolated insert" ON public.expenses
    FOR INSERT TO authenticated
    WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Strict isolated update" ON public.expenses
    FOR UPDATE TO authenticated
    USING ((auth.uid() = user_id))
    WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Strict isolated delete" ON public.expenses
    FOR DELETE TO authenticated
    USING ((auth.uid() = user_id));

CREATE POLICY "Expenses Strict Select" ON public.expenses
    FOR SELECT TO public
    USING (((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL)));

CREATE POLICY "Expenses Strict Insert" ON public.expenses
    FOR INSERT TO public
    WITH CHECK (((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL)));

CREATE POLICY "Expenses Strict Update" ON public.expenses
    FOR UPDATE TO public
    USING (((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL)));

CREATE POLICY "Expenses Strict Delete" ON public.expenses
    FOR DELETE TO public
    USING (((user_id = auth.uid()) OR (user_id IS NULL) OR (auth.uid() IS NULL)));

-- 8. Buat fungsi get_expense_stats asli produksi (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.get_expense_stats(p_user_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(today_total bigint, week_total bigint, month_total bigint, grand_total bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_now_wib TIMESTAMPTZ;
  v_today_start TIMESTAMPTZ;
  v_week_start TIMESTAMPTZ;
  v_month_start TIMESTAMPTZ;
BEGIN
  -- Waktu sekarang di Asia/Jakarta
  v_now_wib := NOW() AT TIME ZONE 'Asia/Jakarta';
  
  -- Awal Hari Ini (00:00:00 WIB)
  v_today_start := DATE_TRUNC('day', v_now_wib) AT TIME ZONE 'Asia/Jakarta';
  
  -- Awal Minggu Ini (Senin 00:00:00 WIB)
  v_week_start := DATE_TRUNC('week', v_now_wib) AT TIME ZONE 'Asia/Jakarta';
  
  -- Awal Bulan Ini (Tanggal 1 00:00:00 WIB)
  v_month_start := DATE_TRUNC('month', v_now_wib) AT TIME ZONE 'Asia/Jakarta';

  RETURN QUERY
  SELECT
    -- Hari ini
    COALESCE(SUM(amount) FILTER (WHERE created_at >= v_today_start), 0)::BIGINT AS today_total,
    -- Minggu ini (Senin - Minggu)
    COALESCE(SUM(amount) FILTER (WHERE created_at >= v_week_start), 0)::BIGINT AS week_total,
    -- Bulan ini
    COALESCE(SUM(amount) FILTER (WHERE created_at >= v_month_start), 0)::BIGINT AS month_total,
    -- Total Keseluruhan
    COALESCE(SUM(amount), 0)::BIGINT AS grand_total
  FROM public.expenses
  WHERE (p_user_id IS NULL AND (user_id IS NULL OR user_id = auth.uid()))
     OR (p_user_id IS NOT NULL AND user_id = p_user_id);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO service_role;

-- 9. Masukkan tepat 75 baris data FIKTIF (100% sintetis, user_id NULL)
-- Termasuk baris uji batas pergantian hari WIB (16:59 UTC = 23:59 WIB vs 17:01 UTC = 00:01 WIB)
INSERT INTO public.expenses (id, created_at, title, amount, user_id) VALUES
(1, '2026-08-01 10:37:22.561811+00', 'Uji Fiktif 01: ATK Kantor', 15000, NULL),
(2, '2026-08-02 08:15:00+00', 'Uji Fiktif 02: Kertas HVS A4', 45000, NULL),
(3, '2026-08-03 11:20:00+00', 'Uji Fiktif 03: Tinta Printer', 85000, NULL),
(4, '2026-08-05 14:00:00+00', 'Uji Fiktif 04: Pengiriman Dokumen', 20000, NULL),
(5, '2026-08-08 09:30:00+00', 'Uji Fiktif 05: Materai 10000', 30000, NULL),
(6, '2026-08-10 13:45:00+00', 'Uji Fiktif 06: Snack Rapat Tim', 60000, NULL),
(7, '2026-08-12 16:10:00+00', 'Uji Fiktif 07: Kopi Bubuk Kantor', 35000, NULL),
(8, '2026-08-15 10:00:00+00', 'Uji Fiktif 08: Map Dokumen Plastik', 25000, NULL),
(9, '2026-08-18 12:15:00+00', 'Uji Fiktif 09: Baterai Wireless Mouse', 18000, NULL),
(10, '2026-08-20 15:30:00+00', 'Uji Fiktif 10: Stepler dan Isi', 22000, NULL),
(11, '2026-08-22 08:50:00+00', 'Uji Fiktif 11: Lakban Bening Besar', 14000, NULL),
(12, '2026-08-25 11:10:00+00', 'Uji Fiktif 12: Pembersih Whiteboard', 16000, NULL),
(13, '2026-08-28 14:25:00+00', 'Uji Fiktif 13: Spidol Whiteboard', 28000, NULL),
(14, '2026-08-30 16:40:00+00', 'Uji Fiktif 14: Binder Clip Campur', 19000, NULL),
(15, '2026-09-01 09:15:00+00', 'Uji Fiktif 15: Pulpen Gel Hitam', 32000, NULL),
(16, '2026-09-03 10:45:00+00', 'Uji Fiktif 16: Gunting Kertas Sedang', 17000, NULL),
(17, '2026-09-05 13:20:00+00', 'Uji Fiktif 17: Penggaris Besi 30cm', 12000, NULL),
(18, '2026-09-07 15:00:00+00', 'Uji Fiktif 18: Box File Arsip', 40000, NULL),
(19, '2026-09-10 08:30:00+00', 'Uji Fiktif 19: Sticky Notes Pastel', 21000, NULL),
(20, '2026-09-12 11:50:00+00', 'Uji Fiktif 20: Cutter dan Refill Pisau', 26000, NULL),
(21, '2026-09-14 14:10:00+00', 'Uji Fiktif 21: Amplop Coklat Folio', 24000, NULL),
(22, '2026-09-16 16:30:00+00', 'Uji Fiktif 22: Penghapus Pensil Paket', 11000, NULL),
(23, '2026-09-18 09:40:00+00', 'Uji Fiktif 23: Correction Tape Refill', 29000, NULL),
(24, '2026-09-20 12:00:00+00', 'Uji Fiktif 24: Kertas Kalkir Roll', 38000, NULL),
(25, '2026-09-22 15:20:00+00', 'Uji Fiktif 25: Stamp Pad Tinta Biru', 23000, NULL),
(26, '2026-09-24 08:45:00+00', 'Uji Fiktif 26: Kabel Ties 20cm', 15000, NULL),
(27, '2026-09-26 11:15:00+00', 'Uji Fiktif 27: Flashdisk Backup 16GB', 65000, NULL),
(28, '2026-09-28 14:35:00+00', 'Uji Fiktif 28: Stopmap Kertas Kuning', 18000, NULL),
(29, '2026-09-30 16:50:00+00', 'Uji Fiktif 29: Tisu Meja Kotak', 27000, NULL),
(30, '2026-10-01 09:10:00+00', 'Uji Fiktif 30: Galon Air Mineral Tim', 20000, NULL),
(31, '2026-10-02 11:30:00+00', 'Uji Fiktif 31: Teh Celup Kotak Isi 50', 16000, NULL),
(32, '2026-10-03 14:00:00+00', 'Uji Fiktif 32: Gula Pasir 1kg', 17500, NULL),
(33, '2026-10-04 16:20:00+00', 'Uji Fiktif 33: Sabun Cuci Tangan Botol', 22500, NULL),
(34, '2026-10-05 08:40:00+00', 'Uji Fiktif 34: Lap Microfiber 3pcs', 25000, NULL),
(35, '2026-10-06 10:55:00+00', 'Uji Fiktif 35: Biskuit Kaleng Tamu', 48000, NULL),
(36, '2026-10-07 13:15:00+00', 'Uji Fiktif 36: Lampu LED Meja 9W', 34000, NULL),
(37, '2026-10-08 15:45:00+00', 'Uji Fiktif 37: Colokan Lubang 4 Kabel 3m', 55000, NULL),
(38, '2026-10-09 09:05:00+00', 'Uji Fiktif 38: Tempat Sampah Mini Meja', 19000, NULL),
(39, '2026-10-10 11:25:00+00', 'Uji Fiktif 39: Kantong Plastik Sampah Roll', 14500, NULL),
(40, '2026-10-11 14:40:00+00', 'Uji Fiktif 40: Busa Cuci Piring Paket 5', 13000, NULL),
(41, '2026-10-12 16:00:00+00', 'Uji Fiktif 41: Pengharum Ruangan Spray', 31000, NULL),
(42, '2026-10-13 08:35:00+00', 'Uji Fiktif 42: Baterai Jam Dinding AA', 15000, NULL),
(43, '2026-10-14 10:50:00+00', 'Uji Fiktif 43: Double Tape Busa Kuat', 21000, NULL),
(44, '2026-10-15 13:10:00+00', 'Uji Fiktif 44: Lem Kertas Stick Jumbo', 18000, NULL),
(45, '2026-10-16 15:30:00+00', 'Uji Fiktif 45: Klip Kertas Logam Box', 9000, NULL),
(46, '2026-10-17 09:20:00+00', 'Uji Fiktif 46: Tali Rafia Roll Besar', 16000, NULL),
(47, '2026-10-18 11:40:00+00', 'Uji Fiktif 47: Spidol Permanen Hitam', 24000, NULL),
(48, '2026-10-19 14:05:00+00', 'Uji Fiktif 48: Kertas Faktur NCR 3 Ply', 42000, NULL),
(49, '2026-10-20 16:25:00+00', 'Uji Fiktif 49: Kwitansi Pembayaran Box', 20000, NULL),
(50, '2026-10-21 08:50:00+00', 'Uji Fiktif 50: Buku Ekspedisi Surat', 23000, NULL),
(51, '2026-10-21 11:15:00+00', 'Uji Fiktif 51: Cap Tanggal Otomatis', 37000, NULL),
(52, '2026-10-21 14:35:00+00', 'Uji Fiktif 52: Tinta Stempel Botol 50ml', 19000, NULL),
(53, '2026-10-22 09:00:00+00', 'Uji Fiktif 53: Kertas Kasir Thermal Roll', 35000, NULL),
(54, '2026-10-22 12:20:00+00', 'Uji Fiktif 54: Plastik Klip Sedang 100pcs', 17000, NULL),
(55, '2026-10-22 15:40:00+00', 'Uji Fiktif 55: Lakban Coklat Packing', 15000, NULL),
(56, '2026-10-23 08:15:00+00', 'Uji Fiktif 56: Bubble Wrap Roll 5m', 28000, NULL),
(57, '2026-10-23 10:30:00+00', 'Uji Fiktif 57: Kardus Box Packing 10pcs', 32000, NULL),
(58, '2026-10-23 13:00:00+00', 'Uji Fiktif 58: Timbangan Digital Mini', 75000, NULL),
(59, '2026-10-23 15:20:00+00', 'Uji Fiktif 59: Pemotong Lakban Dispenser', 26000, NULL),
(60, '2026-10-23 16:45:00+00', 'Uji Fiktif 60: Nota Kontan 2 Ply', 14000, NULL),
(61, '2026-10-24 01:10:00+00', 'Uji Fiktif 61: Spidol Warna Set 12', 36000, NULL),
(62, '2026-10-24 03:15:36.612664+00', 'Uji Fiktif 62: Kertas Buffalo Biru', 21000, NULL),
(63, '2026-10-24 05:00:00+00', 'Uji Fiktif 63: Plastik Mika Jilid A4', 25000, NULL),
(64, '2026-10-24 07:30:00+00', 'Uji Fiktif 64: Kawat Spiral Jilid', 18000, NULL),
(65, '2026-10-24 09:50:00+00', 'Uji Fiktif 65: Pelubang Kertas 2 Lubang', 29000, NULL),
(66, '2026-10-24 11:15:00+00', 'Uji Fiktif 66: Bindex Folio Biru', 33000, NULL),
(67, '2026-10-24 13:40:00+00', 'Uji Fiktif 67: Sekat Guide Arsip 1-31', 22000, NULL),
(68, '2026-10-24 14:55:00+00', 'Uji Fiktif 68: Map Gantung Warna Hijau', 31000, NULL),
(69, '2026-10-24 15:30:00+00', 'Uji Fiktif 69: Label Thermal Barcode Roll', 45000, NULL),
(70, '2026-10-24 16:15:00+00', 'Uji Fiktif 70: Paper Clip Segitiga No.3', 12000, NULL),
-- Baris uji batas 00:00 WIB (23:59 WIB pada 24 Okt vs 00:01 WIB pada 25 Okt):
-- 16:59:00 UTC = 23:59:00 WIB (Tanggal 24 Okt WIB)
(71, '2026-10-24 16:59:00+00', 'Uji Batas WIB: Sebelum Tengah Malam (23:59 WIB)', 50000, NULL),
-- 17:01:00 UTC = 00:01:00 WIB (Tanggal 25 Okt WIB)
(72, '2026-10-24 17:01:00+00', 'Uji Batas WIB: Lewat Tengah Malam (00:01 WIB)', 75000, NULL),
(73, '2026-10-25 01:00:00+00', 'Uji Fiktif 73: Snack Pagi Sandbox', 25000, NULL),
(74, '2026-10-25 03:30:00+00', 'Uji Fiktif 74: Kopi Siang Sandbox', 20000, NULL),
(75, '2026-10-25 06:00:00+00', 'Uji Fiktif 75: Pengeluaran Terakhir Sandbox', 50000, NULL);

-- Sesuaikan nilai sequence dengan ID tertinggi (75)
SELECT setval('public.expenses_id_seq', 75, true);

COMMIT;

-- Validasi hitungan replika sandbox
SELECT 
    count(*) AS total_rows,
    sum(amount) AS total_amount,
    count(*) FILTER (WHERE user_id IS NULL) AS null_user_id_count
FROM public.expenses;
