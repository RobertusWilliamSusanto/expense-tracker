-- ============================================================================
-- 04_rollback.sql: Pemulihan Penuh ke Keadaan Asli INTROSPECTION_JSON_PROD
-- ============================================================================
-- Sifat: RESTORASI DARURAT
-- Tujuan: Mengembalikan struktur tabel, hak akses, 8 policy asli, constraint,
-- dan fungsi stored procedure ke kondisi persis sebelum migrasi L5 dijalankan.
--
-- CATATAN TERKAIT DATA YANG TIDAK OTOMATIS PULIH:
-- 1. Nilai kolom 'user_id' yang telah diisi pada tahap 02 (backfill) tetap
--    menyimpan UUID user dan tidak otomatis di-set kembali ke NULL. Hal ini
--    aman karena policy asli 'Expenses Strict *' mengizinkan (user_id = auth.uid()
--    OR user_id IS NULL OR auth.uid() IS NULL).
-- 2. Transaksi baru yang dibuat oleh user terautentikasi selama periode L5 aktif
--    tetap tersimpan di database.
-- (Jika ingin secara eksplisit me-reset user_id menjadi NULL kembali, lihat opsi
-- query tambahan di bagian akhir file ini).

BEGIN;

-- 1. Hapus 4 policy owner baru
DROP POLICY IF EXISTS "expenses_owner_select" ON public.expenses;
DROP POLICY IF EXISTS "expenses_owner_insert" ON public.expenses;
DROP POLICY IF EXISTS "expenses_owner_update" ON public.expenses;
DROP POLICY IF EXISTS "expenses_owner_delete" ON public.expenses;

-- 2. Pulihkan 8 policy asli dari INTROSPECTION_JSON_PROD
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

-- 3. Kembalikan status RLS (relrowsecurity = true, relforcerowsecurity = false)
ALTER TABLE public.expenses NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- 4. Pulihkan izin akses tabel (berdasarkan JSON 'grants')
-- Pulihkan seluruh hak akses asli termasuk TRUNCATE, TRIGGER, REFERENCES untuk authenticated dan anon:
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO postgres;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.expenses TO service_role;

-- 5. Pulihkan izin akses sequence
-- STATUS ACL SEQUENCE: TIDAK DIKETAHUI DARI JSON INTROSPEKSI AWAL.
-- DIPULIHKAN BERDASARKAN ASUMSI (Menunggu hasil kueri docs/l5-extra-introspection.sql):
GRANT ALL ON SEQUENCE public.expenses_id_seq TO anon;
GRANT ALL ON SEQUENCE public.expenses_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.expenses_id_seq TO postgres;
GRANT ALL ON SEQUENCE public.expenses_id_seq TO service_role;

-- 6. Kembalikan kolom user_id menjadi nullable
ALTER TABLE public.expenses ALTER COLUMN user_id DROP NOT NULL;

-- 7. Kembalikan Foreign Key menjadi ON DELETE CASCADE
ALTER TABLE public.expenses DROP CONSTRAINT IF EXISTS expenses_user_id_fkey;

ALTER TABLE public.expenses ADD CONSTRAINT expenses_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- 8. Bersihkan indeks B-tree user_id
DROP INDEX IF EXISTS public.expenses_user_id_idx;

-- 9. Pulihkan fungsi get_expense_stats asli (SECURITY DEFINER)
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

-- STATUS ACL FUNGSI: TIDAK DIKETAHUI DARI JSON INTROSPEKSI AWAL (hanya ada prosecdef & anon_exec).
-- DIPULIHKAN BERDASARKAN ASUMSI (Menunggu hasil kueri docs/l5-extra-introspection.sql):
GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_expense_stats(uuid) TO service_role;

COMMIT;

-- ============================================================================
-- OPSIONAL: Jika ingin mengosongkan kembali kolom user_id menjadi NULL:
-- UPDATE public.expenses SET user_id = NULL;
-- ============================================================================
