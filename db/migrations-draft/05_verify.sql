-- ============================================================================
-- 05_verify.sql: Kueri Verifikasi Pasca-Migrasi L5 (SQL Editor)
-- ============================================================================
-- Sifat: READ-ONLY & PENGUJIAN OTORISASI
-- Mekanisme: Dijalankan dalam transaksi BEGIN ... ROLLBACK sehingga TIDAK
-- MENINGGALKAN DATA UJI atau efek samping pada database.
--
-- Desain Pengujian:
-- 1. Blok DO Bagian 1-4: Memeriksa integritas skema, constraint, index, status RLS,
--    policy pg_policies, hak akses role (grants), dan status fungsi RPC.
--    Setiap pengecekan memvalidasi kondisi secara otomatis dan mencetak RAISE NOTICE 'OK: ...'.
--    Jika ada satu kondisi tidak sesuai, langsung RAISE EXCEPTION untuk menghentikan skrip.
-- 2. Blok DO Bagian 5: Simulasi peran nyata (authenticated owner, multi-user isolation,
--    dan negative tests lengkap untuk role anon dan authenticated).
-- ============================================================================

BEGIN;

-- ============================================================================
-- BAGIAN 1 - 4: PEMERIKSAAN INTEGRITAS SKEMA, POLICY, GRANTS, & FUNGSI RPC
-- ============================================================================

DO $$
DECLARE
    v_text text;
    v_count bigint;
    v_rls_enabled boolean;
    v_force_rls boolean;
    v_is_sec_definer boolean;
BEGIN
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'MEMULAI VERIFIKASI SKEMA, POLICY, HAK AKSES, DAN FUNGSI RPC (BAGIAN 1-4)';
    RAISE NOTICE '====================================================================';

    -- ------------------------------------------------------------------------
    -- 1. PEMERIKSAAN INTEGRITAS SKEMA & STRUKTUR
    -- ------------------------------------------------------------------------

    -- 1a. Kolom user_id NOT NULL
    SELECT is_nullable INTO v_text
    FROM information_schema.columns
    WHERE table_schema = 'public' 
      AND table_name = 'expenses' 
      AND column_name = 'user_id';

    IF v_text IS NULL THEN
        RAISE EXCEPTION 'CEK 1a GAGAL: Kolom public.expenses.user_id tidak ditemukan!';
    ELSIF v_text <> 'NO' THEN
        RAISE EXCEPTION 'CEK 1a GAGAL: Kolom user_id is_nullable = "%" (harus "NO")!', v_text;
    END IF;
    RAISE NOTICE 'OK: 1a. Kolom public.expenses.user_id berstatus NOT NULL';

    -- 1b. Foreign Key berstatus ON DELETE RESTRICT
    SELECT pg_get_constraintdef(c.oid) INTO v_text
    FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE n.nspname = 'public' 
      AND conname = 'expenses_user_id_fkey';

    IF v_text IS NULL THEN
        RAISE EXCEPTION 'CEK 1b GAGAL: Constraint expenses_user_id_fkey tidak ditemukan!';
    ELSIF v_text NOT LIKE '%ON DELETE RESTRICT%' THEN
        RAISE EXCEPTION 'CEK 1b GAGAL: Definisi constraint "%" tidak memuat ON DELETE RESTRICT!', v_text;
    END IF;
    RAISE NOTICE 'OK: 1b. Foreign Key expenses_user_id_fkey berstatus ON DELETE RESTRICT';

    -- 1c. Keberadaan index expenses_user_id_idx
    SELECT COUNT(*) INTO v_count
    FROM pg_indexes 
    WHERE schemaname = 'public' 
      AND tablename = 'expenses' 
      AND indexname = 'expenses_user_id_idx';

    IF v_count <> 1 THEN
        RAISE EXCEPTION 'CEK 1c GAGAL: Index expenses_user_id_idx tidak ditemukan!';
    END IF;
    RAISE NOTICE 'OK: 1c. Index expenses_user_id_idx terpasang';

    -- 1d. Status RLS (rls_enabled = true, force_rls = false)
    SELECT relrowsecurity, relforcerowsecurity 
    INTO v_rls_enabled, v_force_rls
    FROM pg_class
    WHERE relname = 'expenses' 
      AND relnamespace = 'public'::regnamespace;

    IF v_rls_enabled IS NOT TRUE THEN
        RAISE EXCEPTION 'CEK 1d GAGAL: RLS tidak aktif pada public.expenses (relrowsecurity = %)!', v_rls_enabled;
    ELSIF v_force_rls IS TRUE THEN
        RAISE EXCEPTION 'CEK 1d GAGAL: FORCE RLS aktif (relforcerowsecurity = true)! Harusnya false agar table owner/dashboard tidak terisolasi.';
    END IF;
    RAISE NOTICE 'OK: 1d. RLS aktif (ENABLE RLS, tanpa FORCE RLS)';

    -- ------------------------------------------------------------------------
    -- 2. PEMERIKSAAN KEBIJAKAN KEAMANAN (POLICIES)
    -- ------------------------------------------------------------------------

    -- Total policy harus tepat 4 (expenses_owner_select, insert, update, delete)
    SELECT COUNT(*) INTO v_count
    FROM pg_policies
    WHERE schemaname = 'public' 
      AND tablename = 'expenses';

    IF v_count <> 4 THEN
        RAISE EXCEPTION 'CEK 2 GAGAL: Jumlah policy pada public.expenses = % (harus tepat 4 policy)!', v_count;
    END IF;

    -- Pastikan TIDAK ADA policy untuk role 'anon' atau 'public'
    SELECT COUNT(*) INTO v_count
    FROM pg_policies
    WHERE schemaname = 'public' 
      AND tablename = 'expenses' 
      AND ('anon' = ANY(roles) OR 'public' = ANY(roles));

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'CEK 2 GAGAL: Ditemukan % policy yang terbuka untuk role anon atau public!', v_count;
    END IF;
    RAISE NOTICE 'OK: 2. Tepat 4 policy owner-only terpasang untuk authenticated (tanpa policy anon/public)';

    -- ------------------------------------------------------------------------
    -- 3. PEMERIKSAAN HAK AKSES ROLE (GRANTS)
    -- ------------------------------------------------------------------------

    -- 3a. Pastikan TIDAK ADA izin tersisa untuk role anon pada tabel expenses
    SELECT COUNT(*) INTO v_count
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public' 
      AND table_name = 'expenses' 
      AND grantee = 'anon';

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'CEK 3a GAGAL: Role anon masih memiliki % hak akses pada public.expenses!', v_count;
    END IF;
    RAISE NOTICE 'OK: 3a. Role anon tidak memiliki hak akses pada tabel expenses';

    -- 3b. Pastikan TIDAK ADA izin tersisa untuk role anon pada sequence expenses_id_seq
    SELECT COUNT(*) INTO v_count
    FROM information_schema.role_usage_grants
    WHERE object_schema = 'public' 
      AND object_name = 'expenses_id_seq' 
      AND grantee = 'anon';

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'CEK 3b GAGAL: Role anon masih memiliki % hak akses pada sequence expenses_id_seq!', v_count;
    END IF;
    RAISE NOTICE 'OK: 3b. Role anon tidak memiliki hak akses pada sequence expenses_id_seq';

    -- 3c. Pastikan role authenticated TIDAK MEMILIKI TRUNCATE, TRIGGER, REFERENCES
    SELECT COUNT(*) INTO v_count
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public' 
      AND table_name = 'expenses' 
      AND grantee = 'authenticated'
      AND privilege_type IN ('TRUNCATE', 'TRIGGER', 'REFERENCES');

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'CEK 3c GAGAL: Role authenticated masih memegang % hak berbahaya (TRUNCATE/TRIGGER/REFERENCES)!', v_count;
    END IF;
    RAISE NOTICE 'OK: 3c. Role authenticated dibatasi (hak TRUNCATE, TRIGGER, REFERENCES berhasil dicabut)';

    -- ------------------------------------------------------------------------
    -- 4. PEMERIKSAAN FUNGSI get_expense_stats
    -- ------------------------------------------------------------------------

    -- 4a. Fungsi harus berstatus SECURITY INVOKER (prosecdef = false)
    SELECT p.prosecdef INTO v_is_sec_definer
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' 
      AND p.proname = 'get_expense_stats';

    IF v_is_sec_definer IS NULL THEN
        RAISE EXCEPTION 'CEK 4a GAGAL: Fungsi public.get_expense_stats tidak ditemukan!';
    ELSIF v_is_sec_definer IS TRUE THEN
        RAISE EXCEPTION 'CEK 4a GAGAL: Fungsi get_expense_stats berstatus SECURITY DEFINER (harus SECURITY INVOKER)!';
    END IF;
    RAISE NOTICE 'OK: 4a. Fungsi get_expense_stats berstatus SECURITY INVOKER';

    -- 4b. Izin eksekusi RPC get_expense_stats tidak boleh dimiliki anon
    SELECT COUNT(*) INTO v_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public' 
      AND routine_name = 'get_expense_stats'
      AND grantee = 'anon';

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'CEK 4b GAGAL: Role anon memiliki hak eksekusi pada get_expense_stats!';
    END IF;
    RAISE NOTICE 'OK: 4b. Role anon tidak memiliki hak eksekusi pada get_expense_stats';

    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'SEMUA CEK BAGIAN 1 - 4 SUKSES MEMENUHI SPESIFIKASI L5!';
    RAISE NOTICE '====================================================================';
END $$;

-- ============================================================================
-- BAGIAN 5: SIMULASI OTORISASI, UJI POSITIF OWNER & UJI PENOLAKAN KETAT
-- ============================================================================

DO $$
DECLARE
    v_owner_uuid uuid := '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid;
    v_other_uuid uuid := 'a0000000-0000-0000-0000-000000000001'::uuid;
    v_count bigint;
    v_inserted_id bigint;
    v_row_count bigint;
    v_owner_sum bigint;
    v_stats_rec record;
BEGIN
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'MEMULAI SIMULASI OTORISASI, UJI POSITIF OWNER & PENOLAKAN KETAT (BAGIAN 5)';
    RAISE NOTICE '====================================================================';

    -- ------------------------------------------------------------------------
    -- 5A. SIMULASI PENGGUNA OWNER YANG SAH (ROLE AUTHENTICATED, SUB = OWNER)
    -- ------------------------------------------------------------------------
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_owner_uuid), true);

    -- 5a.1. Uji SELECT data milik sendiri
    SELECT COUNT(*) INTO v_count FROM public.expenses;
    IF v_count = 0 THEN
        RAISE EXCEPTION 'VERIFIKASI 5A.1 GAGAL: Owner tidak dapat melihat data miliknya sendiri via SELECT!';
    END IF;
    RAISE NOTICE 'OK: 5a.1. Owner berhasil SELECT data milik sendiri (% baris terlihat)', v_count;

    -- 5a.2. Uji INSERT dengan user_id = owner TANPA MENYEBUT ID
    -- Membuktikan bahwa hak DEFAULT nextval pada sequence/identity bekerja untuk authenticated
    INSERT INTO public.expenses (title, amount, user_id)
    VALUES ('Uji Verifikasi Owner Sah Tanpa ID', 75000, v_owner_uuid)
    RETURNING id INTO v_inserted_id;

    IF v_inserted_id IS NULL THEN
        RAISE EXCEPTION 'VERIFIKASI 5A.2 GAGAL: INSERT owner berhasil tapi tidak mengembalikan id!';
    END IF;
    RAISE NOTICE 'OK: 5a.2. INSERT owner tanpa id BERHASIL (id: %, hak sequence/identity cukup)', v_inserted_id;

    -- 5a.3. Uji penolakan INSERT dengan user_id milik pengguna lain (WITH CHECK violation)
    BEGIN
        INSERT INTO public.expenses (title, amount, user_id)
        VALUES ('Uji Spoofing User ID', 25000, v_other_uuid);
        RAISE EXCEPTION 'VERIFIKASI 5A.3 GAGAL: Authenticated berhasil INSERT dengan user_id milik user lain!';
    EXCEPTION 
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'OK: 5a.3. INSERT dengan user_id lain DITOLAK via RLS WITH CHECK (insufficient_privilege / 42501)';
        WHEN check_violation THEN
            RAISE NOTICE 'OK: 5a.3. INSERT dengan user_id lain DITOLAK via check_violation';
    END;

    -- 5a.4. Uji penolakan UPDATE mengubah user_id menjadi milik pengguna lain (WITH CHECK violation)
    BEGIN
        UPDATE public.expenses 
        SET user_id = v_other_uuid 
        WHERE id = v_inserted_id;
        RAISE EXCEPTION 'VERIFIKASI 5A.4 GAGAL: Authenticated berhasil mengubah user_id miliknya ke UUID lain!';
    EXCEPTION 
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'OK: 5a.4. UPDATE mengubah user_id ke UUID lain DITOLAK via RLS WITH CHECK (insufficient_privilege / 42501)';
        WHEN check_violation THEN
            RAISE NOTICE 'OK: 5a.4. UPDATE mengubah user_id ke UUID lain DITOLAK via check_violation';
    END;

    -- 5a.5. Uji UPDATE baris milik UUID lain (harus mempengaruhi 0 baris)
    UPDATE public.expenses 
    SET title = 'Uji Manipulasi Baris User Lain' 
    WHERE user_id = v_other_uuid;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;

    IF v_row_count <> 0 THEN
        RAISE EXCEPTION 'VERIFIKASI 5A.5 GAGAL: UPDATE baris milik UUID lain mempengaruhi % baris (harus 0)!', v_row_count;
    END IF;
    RAISE NOTICE 'OK: 5a.5. UPDATE baris milik UUID lain mempengaruhi 0 baris (terisolasi penuh)';

    -- 5a.6. Uji DELETE baris milik UUID lain (harus mempengaruhi 0 baris)
    DELETE FROM public.expenses 
    WHERE user_id = v_other_uuid;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;

    IF v_row_count <> 0 THEN
        RAISE EXCEPTION 'VERIFIKASI 5A.6 GAGAL: DELETE baris milik UUID lain mempengaruhi % baris (harus 0)!', v_row_count;
    END IF;
    RAISE NOTICE 'OK: 5a.6. DELETE baris milik UUID lain mempengaruhi 0 baris (terisolasi penuh)';

    -- 5a.7. Uji TRUNCATE oleh role authenticated (harus DITOLAK)
    BEGIN
        EXECUTE 'TRUNCATE TABLE public.expenses';
        RAISE EXCEPTION 'VERIFIKASI 5A.7 GAGAL: Role authenticated berhasil mengeksekusi TRUNCATE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'OK: 5a.7. TRUNCATE oleh role authenticated berhasil DITOLAK (insufficient_privilege)';
    END;

    -- 5a.8. Uji kecocokan hasil get_expense_stats(owner) grand_total = SUM(amount) baris owner
    SELECT * INTO v_stats_rec FROM public.get_expense_stats(v_owner_uuid);
    SELECT COALESCE(SUM(amount), 0) INTO v_owner_sum FROM public.expenses WHERE user_id = v_owner_uuid;

    IF v_stats_rec.grand_total <> v_owner_sum THEN
        RAISE EXCEPTION 'VERIFIKASI 5A.8 GAGAL: get_expense_stats grand_total (Rp %) != SUM(amount) owner (Rp %)!',
                        v_stats_rec.grand_total, v_owner_sum;
    END IF;
    RAISE NOTICE 'OK: 5a.8. get_expense_stats(owner) grand_total (Rp %) cocok persis dengan SUM(amount) baris owner (Rp %)',
                 v_stats_rec.grand_total, v_owner_sum;

    -- ------------------------------------------------------------------------
    -- 5B. SIMULASI PENGGUNA LAIN (MULTI-USER ISOLATION: SUB = OTHER_UUID)
    -- ------------------------------------------------------------------------
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_other_uuid), true);

    SELECT COUNT(*) INTO v_count FROM public.expenses;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'VERIFIKASI 5B GAGAL: Pengguna lain dapat melihat % baris data milik owner!', v_count;
    END IF;
    RAISE NOTICE 'OK: 5b. Pengguna lain melihat 0 baris transaksi milik owner (Isolasi antar-user sempurna)';

    -- ------------------------------------------------------------------------
    -- 5C. SIMULASI ROLE ANONIM (NEGATIVE TESTS LENGKAP)
    -- ------------------------------------------------------------------------
    PERFORM set_config('role', 'anon', true);
    PERFORM set_config('request.jwt.claims', '{"role": "anon"}', true);

    -- 5c.1. Uji SELECT anonim (harus ditolak atau menghasilkan 0 baris via RLS)
    BEGIN
        SELECT COUNT(*) INTO v_count FROM public.expenses;
        IF v_count <> 0 THEN
            RAISE EXCEPTION 'VERIFIKASI 5C.1 GAGAL: Role anonim dapat melihat % baris data!', v_count;
        END IF;
        RAISE NOTICE 'OK: 5c.1. SELECT anonim menghasilkan 0 baris (Terisolasi via RLS)';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'OK: 5c.1. SELECT anonim DITOLAK (insufficient_privilege)';
    END;

    -- 5c.2. Uji INSERT anonim tanpa id (harus DITOLAK)
    BEGIN
        INSERT INTO public.expenses (title, amount, user_id) 
        VALUES ('Uji Anon Ilegal', 10000, v_owner_uuid);
        RAISE EXCEPTION 'VERIFIKASI 5C.2 GAGAL: Role anonim berhasil mengeksekusi INSERT!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'OK: 5c.2. INSERT anonim DITOLAK (insufficient_privilege)';
    END;

    -- 5c.3. Uji UPDATE anonim (harus DITOLAK)
    BEGIN
        UPDATE public.expenses SET title = 'Defaced by Anon' WHERE id = 1;
        RAISE EXCEPTION 'VERIFIKASI 5C.3 GAGAL: Role anonim berhasil mengeksekusi UPDATE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'OK: 5c.3. UPDATE anonim DITOLAK (insufficient_privilege)';
    END;

    -- 5c.4. Uji DELETE anonim (harus DITOLAK)
    BEGIN
        DELETE FROM public.expenses WHERE id = 1;
        RAISE EXCEPTION 'VERIFIKASI 5C.4 GAGAL: Role anonim berhasil mengeksekusi DELETE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'OK: 5c.4. DELETE anonim DITOLAK (insufficient_privilege)';
    END;

    -- 5c.5. Uji TRUNCATE anonim (harus DITOLAK)
    BEGIN
        EXECUTE 'TRUNCATE TABLE public.expenses';
        RAISE EXCEPTION 'VERIFIKASI 5C.5 GAGAL: Role anonim berhasil mengeksekusi TRUNCATE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'OK: 5c.5. TRUNCATE anonim DITOLAK (insufficient_privilege)';
    END;

    -- 5c.6. Uji EXECUTE RPC get_expense_stats anonim (harus DITOLAK)
    BEGIN
        SELECT * INTO v_stats_rec FROM public.get_expense_stats();
        RAISE EXCEPTION 'VERIFIKASI 5C.6 GAGAL: Role anonim berhasil mengeksekusi RPC get_expense_stats!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'OK: 5c.6. EXECUTE RPC get_expense_stats anonim DITOLAK (insufficient_privilege)';
    END;

    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'SELURUH PENGUJIAN OTORISASI & NEGATIVE TESTS (BAGIAN 5) SUKSES!';
    RAISE NOTICE '====================================================================';
END $$;

ROLLBACK; -- Pastikan transaksi pengujian dibatalkan tanpa meninggalkan jejak
