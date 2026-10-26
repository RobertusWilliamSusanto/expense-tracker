-- ============================================================================
-- 05_verify.sql: Kueri Verifikasi Pasca-Migrasi L5 (SQL Editor)
-- ============================================================================
-- Sifat: READ-ONLY & PENGUJIAN OTORISASI
-- Tujuan: Memvalidasi secara komprehensif bahwa skema, constraint, RLS, hak
-- akses, penolakan akses tidak sah (negative tests), dan isolasi data multi-user
-- bekerja persis sesuai spesifikasi L5.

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

-- 1d. Verifikasi status RLS (rls_enabled = true, force_rls = false)
SELECT 
    relname, 
    relrowsecurity AS rls_enabled, 
    relforcerowsecurity AS force_rls_enabled
FROM pg_class
WHERE relname = 'expenses' 
  AND relnamespace = 'public'::regnamespace;
-- HASIL DIHARAPKAN: rls_enabled = true, force_rls_enabled = false (FORCE RLS sengaja tidak dipakai)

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

-- 3c. Pastikan role authenticated TIDAK MEMILIKI hak TRUNCATE, TRIGGER, REFERENCES
SELECT privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public' 
  AND table_name = 'expenses' 
  AND grantee = 'authenticated'
  AND privilege_type IN ('TRUNCATE', 'TRIGGER', 'REFERENCES');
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
-- 5. SIMULASI OTORISASI & UJI PENOLAKAN KETAT (NEGATIVE TESTS)
-- ============================================================================

DO $$
DECLARE
    v_owner_uuid uuid := '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid;
    v_other_uuid uuid := 'a0000000-0000-0000-0000-000000000001'::uuid;
    v_count bigint;
    v_rec record;
BEGIN
    RAISE NOTICE 'Memulai simulasi otorisasi multi-user dan pengujian penolakan hak...';

    -- ------------------------------------------------------------------------
    -- UJI COBA A: Simulasi User Owner yang Sah
    -- ------------------------------------------------------------------------
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_owner_uuid), true);

    SELECT COUNT(*) INTO v_count FROM public.expenses;
    RAISE NOTICE 'Uji Owner (SELECT): Terlihat % baris transaksi.', v_count;

    IF v_count = 0 THEN
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Owner tidak dapat melihat data miliknya sendiri!';
    END IF;

    -- Uji TRUNCATE oleh authenticated (HARUS DITOLAK)
    BEGIN
        EXECUTE 'TRUNCATE TABLE public.expenses';
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Role authenticated berhasil mengeksekusi TRUNCATE! Harusnya ditolak.';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Uji TRUNCATE authenticated: SUKSES DITOLAK (insufficient_privilege) - Sesuai harapan.';
    END;

    -- ------------------------------------------------------------------------
    -- UJI COBA B: Simulasi User Lain (Penyusup / Multi-User Isolation)
    -- ------------------------------------------------------------------------
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_other_uuid), true);

    SELECT COUNT(*) INTO v_count FROM public.expenses;
    RAISE NOTICE 'Uji User Lain (SELECT): Terlihat % baris transaksi.', v_count;

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'VERIFIKASI GAGAL: User lain dapat melihat % baris data milik owner!', v_count;
    END IF;

    -- ------------------------------------------------------------------------
    -- UJI COBA C: Simulasi Role Anonim (Negative Tests Lengkap)
    -- ------------------------------------------------------------------------
    PERFORM set_config('role', 'anon', true);
    PERFORM set_config('request.jwt.claims', '{"role": "anon"}', true);

    -- 1. Uji SELECT anonim (HARUS DITOLAK atau 0 baris via RLS)
    BEGIN
        SELECT COUNT(*) INTO v_count FROM public.expenses;
        IF v_count <> 0 THEN
            RAISE EXCEPTION 'VERIFIKASI GAGAL: Role anonim dapat melihat % baris data!', v_count;
        END IF;
        RAISE NOTICE 'Uji SELECT anon: 0 baris (Terisolasi via RLS).';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Uji SELECT anon: SUKSES DITOLAK (insufficient_privilege).';
    END;

    -- 2. Uji INSERT anonim (HARUS DITOLAK)
    BEGIN
        INSERT INTO public.expenses (title, amount, user_id) 
        VALUES ('Uji Anon Ilegal', 10000, v_owner_uuid);
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Role anonim berhasil mengeksekusi INSERT!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Uji INSERT anon: SUKSES DITOLAK (insufficient_privilege) - Sesuai harapan.';
    END;

    -- 3. Uji UPDATE anonim (HARUS DITOLAK)
    BEGIN
        UPDATE public.expenses SET title = 'Defaced' WHERE id = 1;
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Role anonim berhasil mengeksekusi UPDATE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Uji UPDATE anon: SUKSES DITOLAK (insufficient_privilege) - Sesuai harapan.';
    END;

    -- 4. Uji DELETE anonim (HARUS DITOLAK)
    BEGIN
        DELETE FROM public.expenses WHERE id = 1;
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Role anonim berhasil mengeksekusi DELETE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Uji DELETE anon: SUKSES DITOLAK (insufficient_privilege) - Sesuai harapan.';
    END;

    -- 5. Uji TRUNCATE anonim (HARUS DITOLAK)
    BEGIN
        EXECUTE 'TRUNCATE TABLE public.expenses';
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Role anonim berhasil mengeksekusi TRUNCATE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Uji TRUNCATE anon: SUKSES DITOLAK (insufficient_privilege) - Sesuai harapan.';
    END;

    -- 6. Uji EXECUTE RPC get_expense_stats anonim (HARUS DITOLAK)
    BEGIN
        SELECT * INTO v_rec FROM public.get_expense_stats();
        RAISE EXCEPTION 'VERIFIKASI GAGAL: Role anonim berhasil mengeksekusi get_expense_stats!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Uji EXECUTE RPC anon: SUKSES DITOLAK (insufficient_privilege) - Sesuai harapan.';
    END;

    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'SELURUH PENGUJIAN OTORISASI & NEGATIVE TESTS PADA 05_verify.sql SUKSES!';
    RAISE NOTICE '====================================================================';
END $$;

ROLLBACK; -- Pastikan sesi pengujian di-rollback ke peran semula
