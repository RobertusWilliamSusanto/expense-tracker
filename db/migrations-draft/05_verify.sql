-- ============================================================================
-- 05_verify.sql: Kueri Verifikasi Pasca-Migrasi L5 (SQL Editor)
-- ============================================================================
-- Sifat: READ-ONLY & PENGUJIAN OTORISASI
-- Tujuan: Memvalidasi secara komprehensif bahwa skema, constraint, RLS, hak
-- akses, dan isolasi data multi-user bekerja persis sesuai spesifikasi L5.

BEGIN;

-- ============================================================================
-- 1. PEMERIKSAAN INTEGRITAS SKEMA & STRUKTUR
-- ============================================================================

-- 1a. Verifikasi kolom user_id NOT NULL
SELECT 
    column_name, 
    data_type, 
    is_nullable, 
    column_default
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'expenses' 
  AND column_name = 'user_id';
-- HASIL DIHARAPKAN: is_nullable = 'NO'

-- 1b. Verifikasi Foreign Key berstatus ON DELETE RESTRICT
SELECT 
    conname AS constraint_name, 
    pg_get_constraintdef(c.oid) AS constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace
WHERE n.nspname = 'public' 
  AND conname = 'expenses_user_id_fkey';
-- HASIL DIHARAPKAN: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT

-- 1c. Verifikasi keberadaan index expenses_user_id_idx
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE schemaname = 'public' 
  AND tablename = 'expenses' 
  AND indexname = 'expenses_user_id_idx';
-- HASIL DIHARAPKAN: 1 baris ditemukan

-- 1d. Verifikasi status RLS dan FORCE RLS
SELECT 
    relname, 
    relrowsecurity AS rls_enabled, 
    relforcerowsecurity AS force_rls_enabled
FROM pg_class
WHERE relname = 'expenses' 
  AND relnamespace = 'public'::regnamespace;
-- HASIL DIHARAPKAN: rls_enabled = true, force_rls_enabled = true

-- ============================================================================
-- 2. PEMERIKSAAN KEBIJAKAN KEAMANAN (POLICIES)
-- ============================================================================
SELECT 
    policyname, 
    roles, 
    cmd, 
    qual, 
    with_check
FROM pg_policies
WHERE schemaname = 'public' 
  AND tablename = 'expenses'
ORDER BY policyname;
-- HASIL DIHARAPKAN: Tepat 4 baris policy (expenses_owner_*), roles = {authenticated},
-- TIDAK ADA policy untuk role 'public' atau 'anon'.

-- ============================================================================
-- 3. PEMERIKSAAN HAK AKSES ROLE (GRANTS)
-- ============================================================================

-- 3a. Pastikan TIDAK ADA izin tersisa untuk role anon pada tabel expenses
SELECT grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public' 
  AND table_name = 'expenses' 
  AND grantee = 'anon';
-- HASIL DIHARAPKAN: 0 baris (kosong)

-- 3b. Pastikan TIDAK ADA izin tersisa untuk role anon pada sequence expenses_id_seq
SELECT grantee, privilege_type
FROM information_schema.role_usage_grants
WHERE object_schema = 'public' 
  AND object_name = 'expenses_id_seq' 
  AND grantee = 'anon';
-- HASIL DIHARAPKAN: 0 baris (kosong)

-- ============================================================================
-- 4. PEMERIKSAAN FUNGSI get_expense_stats
-- ============================================================================
SELECT 
    p.proname, 
    p.prosecdef AS is_security_definer,
    pg_get_functiondef(p.oid) AS full_definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' 
  AND p.proname = 'get_expense_stats';
-- HASIL DIHARAPKAN: is_security_definer = false (SECURITY INVOKER)

-- 4b. Izin eksekusi fungsi get_expense_stats
SELECT grantee, privilege_type
FROM information_schema.routine_privileges
WHERE routine_schema = 'public' 
  AND routine_name = 'get_expense_stats'
  AND grantee = 'anon';
-- HASIL DIHARAPKAN: 0 baris (anon dilarang mengeksekusi)

-- ============================================================================
-- 5. SIMULASI OTORISASI MULTI-USER DI TINGKAT DATABASE
-- ============================================================================

DO $$
DECLARE
    v_owner_uuid uuid := '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid;
    v_other_uuid uuid := 'a0000000-0000-0000-0000-000000000001'::uuid;
    v_count bigint;
BEGIN
    -- Uji Coba A: Simulasi User Owner
    -- Set konteks sesi Supabase Auth ke UUID Owner
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_owner_uuid), true);

    SELECT COUNT(*) INTO v_count FROM public.expenses;
    RAISE NOTICE 'Simulasi Owner: Terlihat % baris transaksi (Harus > 0).', v_count;

    IF v_count = 0 THEN
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Owner tidak dapat melihat data miliknya sendiri!';
    END IF;

    -- Uji Coba B: Simulasi User Lain (Penyusup)
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_other_uuid), true);

    SELECT COUNT(*) INTO v_count FROM public.expenses;
    RAISE NOTICE 'Simulasi User Lain: Terlihat % baris transaksi (Harus 0).', v_count;

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'VERIFIKASI GAGAL: User lain dapat melihat % baris data milik owner!', v_count;
    END IF;

    -- Uji Coba C: Simulasi Role Anonim
    PERFORM set_config('role', 'anon', true);
    PERFORM set_config('request.jwt.claims', '{"role": "anon"}', true);

    BEGIN
        SELECT COUNT(*) INTO v_count FROM public.expenses;
        -- Jika lolos tanpa error permission denied karena RLS, harus mengembalikan 0 baris
        IF v_count <> 0 THEN
            RAISE EXCEPTION 'VERIFIKASI GAGAL: Role anonim dapat melihat % baris data!', v_count;
        END IF;
        RAISE NOTICE 'Simulasi Anon: Mengembalikan 0 baris via RLS.';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Simulasi Anon: Kueri ditolak langsung di tingkat tabel (insufficient_privilege) - SANGAT BAIK.';
    END;

    RAISE NOTICE 'SELURUH PENGUJIAN OTORISASI PADA 05_verify.sql SUKSES!';
END $$;

ROLLBACK; -- Pastikan sesi pengujian di-rollback ke peran semula
