-- ============================================================================
-- 03b_fix_stats_timezone.sql: Perbaikan Hipotesis Bug Zona Waktu get_expense_stats
-- ============================================================================
-- STATUS: DRAF OPSIONAL (TIDAK MASUK RANTAI UTAMA 00-03)
-- LABEL: HANYA DIJALANKAN JIKA PROBE (05b_tz_probe.sql) MEMBUKTIKAN BUG!
--
-- MASALAH YANG DIPERBAIKI (HIPOTESIS, MENUNGGU PROBE):
-- Pada definisi asli produksi (function_def), variabel v_now_wib dideklarasikan sebagai
-- TIMESTAMPTZ. Turunan teoritis pergeseran batas waktu pada sesi UTC (standar Supabase):
-- 1. NOW() AT TIME ZONE 'Asia/Jakarta' menghasilkan TIMESTAMP WITHOUT TIME ZONE (jam dinding WIB).
-- 2. Pada sesi UTC, nilai ini dimasukkan ke v_now_wib (TIMESTAMPTZ), sehingga dibaca sebagai UTC
--    (+7 jam dari jam dinding WIB).
-- 3. DATE_TRUNC('day', v_now_wib) memotong di awal hari UTC (00:00 UTC).
-- 4. AT TIME ZONE 'Asia/Jakarta' menambah +7 jam lagi (mengonversi 00:00 UTC menjadi 07:00 WIB tanpa zona).
-- 5. Ketika disimpan kembali ke TIMESTAMPTZ (v_today_start), sesi UTC menganggap 07:00 sebagai 07:00 UTC (= 14:00 WIB).
-- 6. Akibatnya, batas buggy teoritis bergeser 14 JAM setelah awal hari WIB yang benar (14:00 WIB vs 00:00 WIB / 17:00 UTC kemarin).
--    Transaksi yang dicatat antara 00:00 WIB hingga 13:59 WIB berpotensi HILANG dari today_total.
--
-- DAMPAK TERHADAP TAMPILAN PENGGUNA (UI):
-- - Penerapan migrasi 03b ini akan MENGUBAH ANGKA "hari ini / minggu ini / bulan ini" di UI aplikasi web.
--   Transaksi yang sebelumnya tidak terhitung akibat batas buggy 14:00 WIB akan kembali muncul.
-- - Sebagai perbandingan, implementasi demo lokal pada LocalExpenseRepository.getStats menghitung
--   statistik menggunakan batas jam dinding WIB yang benar (00:00:00 WIB). Dengan 03b, hasil statistik
--   di database produksi/sandbox akan konsisten dengan logika LocalExpenseRepository.
--
-- PERBAIKAN MINIMAL:
-- Mengubah deklarasi v_now_wib dari TIMESTAMPTZ menjadi TIMESTAMP (without timezone).
-- Logika lain, SECURITY INVOKER, dan hak akses authenticated tetap dipertahankan.

-- DIFF TERHADAP DEFINISI ASLI PRODUKSI (function_def):
-- ----------------------------------------------------------------------------
-- @@ -4,3 +4,3 @@
--   LANGUAGE plpgsql
-- - SECURITY DEFINER
-- + SECURITY INVOKER
-- @@ -7,1 +7,1 @@
-- -   v_now_wib TIMESTAMPTZ;
-- +   v_now_wib TIMESTAMP;
-- @@ -30,4 +30,4 @@
-- - WHERE (p_user_id IS NULL AND (user_id IS NULL OR user_id = auth.uid()))
-- -    OR (p_user_id IS NOT NULL AND user_id = p_user_id);
-- + WHERE (p_user_id IS NULL AND user_id = auth.uid())
-- +    OR (p_user_id IS NOT NULL AND user_id = p_user_id AND user_id = auth.uid());
-- ----------------------------------------------------------------------------

BEGIN;

CREATE OR REPLACE FUNCTION public.get_expense_stats(p_user_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(today_total bigint, week_total bigint, month_total bigint, grand_total bigint)
 LANGUAGE plpgsql
 SECURITY INVOKER
AS $function$
DECLARE
  v_now_wib TIMESTAMP; -- DIPERBAIKI: TIMESTAMP tanpa zona waktu (menyimpan jam dinding WIB murni)
  v_today_start TIMESTAMPTZ;
  v_week_start TIMESTAMPTZ;
  v_month_start TIMESTAMPTZ;
BEGIN
  -- Waktu sekarang di Asia/Jakarta (menghasilkan timestamp without time zone)
  v_now_wib := NOW() AT TIME ZONE 'Asia/Jakarta';
  
  -- Awal Hari Ini (00:00:00 WIB, dikonversi kembali ke timestamptz)
  v_today_start := DATE_TRUNC('day', v_now_wib) AT TIME ZONE 'Asia/Jakarta';
  
  -- Awal Minggu Ini (Senin 00:00:00 WIB, dikonversi kembali ke timestamptz)
  v_week_start := DATE_TRUNC('week', v_now_wib) AT TIME ZONE 'Asia/Jakarta';
  
  -- Awal Bulan Ini (Tanggal 1 00:00:00 WIB, dikonversi kembali ke timestamptz)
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
  WHERE (p_user_id IS NULL AND user_id = auth.uid())
     OR (p_user_id IS NOT NULL AND user_id = p_user_id AND user_id = auth.uid());
END;
$function$;

-- Cabut hak eksekusi RPC dari anon dan PUBLIC, berikan hanya ke authenticated
REVOKE ALL ON FUNCTION public.get_expense_stats(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO authenticated;

COMMIT;
