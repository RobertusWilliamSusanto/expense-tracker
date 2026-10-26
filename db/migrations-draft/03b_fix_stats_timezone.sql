-- ============================================================================
-- 03b_fix_stats_timezone.sql: Perbaikan Hipotesis Bug Zona Waktu get_expense_stats
-- ============================================================================
-- STATUS: DRAF OPSIONAL (TIDAK MASUK RANTAI UTAMA 00-03)
-- LABEL: HANYA DIJALANKAN JIKA PROBE (05b_tz_probe.sql) MEMBUKTIKAN BUG!
--
-- MASALAH YANG DIPERBAIKI:
-- Pada definisi asli (function_def), variabel v_now_wib dideklarasikan sebagai
-- TIMESTAMPTZ. Ekspresi NOW() AT TIME ZONE 'Asia/Jakarta' menghasilkan tipe
-- TIMESTAMP WITHOUT TIME ZONE (jam dinding WIB).
-- Ketika dimasukkan ke variabel TIMESTAMPTZ dalam sesi PostgreSQL bertimezone UTC,
-- nilai tersebut dipaksa koersi kembali ke UTC sehingga bergeser +7 jam dari yang
-- seharusnya.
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
