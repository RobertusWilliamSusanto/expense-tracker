-- ============================================================================
-- 03_enable_rls.sql: Penegakan RLS Ketat, Hak Akses, dan Pengamanan Fungsi RPC
-- ============================================================================
-- Sifat: PENGUATAN KEAMANAN (Breaking change terhadap akses publik tanpa login)
-- Prasyarat: 01_prepare_user_id.sql dan 02_backfill.sql telah selesai sukses.
--
-- Perubahan Utama:
-- 1. Mengunci kolom user_id menjadi NOT NULL.
-- 2. Mengubah Foreign Key menjadi ON DELETE RESTRICT (mencegah data terhapus jika user auth terhapus).
-- 3. Menghapus 8 policy warisan lama (yang memiliki celah OR user_id IS NULL OR auth.uid() IS NULL).
-- 4. Mengaktifkan RLS dan FORCE ROW LEVEL SECURITY.
-- 5. Membuat 4 policy baru khusus role 'authenticated' dengan isolasi identitas ketat.
-- 6. Mencabut SELURUH izin (REVOKE ALL) dari 'anon' dan 'PUBLIC' pada tabel dan sequence.
-- 7. Memperbarui fungsi get_expense_stats menjadi SECURITY INVOKER dengan izin khusus 'authenticated'.
-- 8. Tanpa DROP PUBLICATION (karena JSON introspeksi membuktikan publications kosong).

BEGIN;

-- 1. Kunci integritas kolom user_id
ALTER TABLE public.expenses ALTER COLUMN user_id SET NOT NULL;

-- 2. Ganti constraint Foreign Key menjadi ON DELETE RESTRICT
ALTER TABLE public.expenses DROP CONSTRAINT expenses_user_id_fkey;

ALTER TABLE public.expenses ADD CONSTRAINT expenses_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

-- 3. Hapus 8 policy lama yang longgar
DROP POLICY IF EXISTS "Strict isolated select" ON public.expenses;
DROP POLICY IF EXISTS "Strict isolated insert" ON public.expenses;
DROP POLICY IF EXISTS "Strict isolated update" ON public.expenses;
DROP POLICY IF EXISTS "Strict isolated delete" ON public.expenses;
DROP POLICY IF EXISTS "Expenses Strict Select" ON public.expenses;
DROP POLICY IF EXISTS "Expenses Strict Insert" ON public.expenses;
DROP POLICY IF EXISTS "Expenses Strict Update" ON public.expenses;
DROP POLICY IF EXISTS "Expenses Strict Delete" ON public.expenses;

-- 4. Pastikan RLS aktif dan pertimbangkan FORCE ROW LEVEL SECURITY
-- Penjelasan Pilihan FORCE RLS:
-- Tanpa FORCE RLS, role table owner (postgres) membypass RLS saat menjalankan kueri.
-- Mengaktifkan FORCE ROW LEVEL SECURITY memastikan aturan RLS ditegakkan secara konsisten
-- bahkan terhadap table owner jika tidak menggunakan hak superuser bypass.
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses FORCE ROW LEVEL SECURITY;

-- 5. Buat 4 policy owner-only baru untuk role 'authenticated'
-- Menggunakan subquery (select auth.uid()) untuk mencegah re-evaluasi per baris (optimasi query plan).
CREATE POLICY "expenses_owner_select" ON public.expenses
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "expenses_owner_insert" ON public.expenses
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "expenses_owner_update" ON public.expenses
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "expenses_owner_delete" ON public.expenses
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- 6. Cabut seluruh hak akses publik dan anonim
REVOKE ALL ON TABLE public.expenses FROM anon, PUBLIC;
REVOKE ALL ON SEQUENCE public.expenses_id_seq FROM anon, PUBLIC;

-- Berikan hak operasional yang sah hanya kepada role 'authenticated'
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.expenses TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.expenses_id_seq TO authenticated;

-- 7. Perbarui fungsi get_expense_stats
-- DIFF TERHADAP DEFINISI ASLI PRODUKSI (function_def):
-- ----------------------------------------------------------------------------
-- @@ -4,3 +4,3 @@
--   LANGUAGE plpgsql
-- - SECURITY DEFINER
-- + SECURITY INVOKER
-- @@ -30,4 +30,4 @@
-- - WHERE (p_user_id IS NULL AND (user_id IS NULL OR user_id = auth.uid()))
-- -    OR (p_user_id IS NOT NULL AND user_id = p_user_id);
-- + WHERE (p_user_id IS NULL AND user_id = auth.uid())
-- +    OR (p_user_id IS NOT NULL AND user_id = p_user_id AND user_id = auth.uid());
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_expense_stats(p_user_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(today_total bigint, week_total bigint, month_total bigint, grand_total bigint)
 LANGUAGE plpgsql
 SECURITY INVOKER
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
  WHERE (p_user_id IS NULL AND user_id = auth.uid())
     OR (p_user_id IS NOT NULL AND user_id = p_user_id AND user_id = auth.uid());
END;
$function$;

-- Cabut hak eksekusi RPC dari anon dan PUBLIC, berikan hanya ke authenticated
REVOKE ALL ON FUNCTION public.get_expense_stats(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO authenticated;

COMMIT;
