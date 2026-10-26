-- ============================================================================
-- 00_precheck.sql: Pemeriksaan Kondisi Awal Skema Sebelum Migrasi L5
-- ============================================================================
-- Sifat: READ-ONLY (Tidak mengubah data maupun struktur skema)
-- Aturan R4: Tanpa "IF NOT EXISTS" yang menutupi kegagalan. Jika salah satu
-- kondisi awal tidak cocok dengan INTROSPECTION_JSON_PROD, script langsung
-- memicu RAISE EXCEPTION untuk membatalkan proses sebelum perubahan dilakukan.

DO $$
DECLARE
    v_table_exists boolean;
    v_col_count integer;
    v_user_id_nullable text;
    v_user_id_type text;
    v_pkey_exists boolean;
    v_fkey_exists boolean;
    v_rls_active boolean;
    v_policy_count integer;
    v_proc_secdef boolean;
    v_seq_exists boolean;
    v_anon_has_truncate boolean;
    v_current_rows bigint;
    v_null_user_rows bigint;
BEGIN
    RAISE NOTICE 'Memulai pre-check skema database terhadap INTROSPECTION_JSON_PROD...';

    -- 1. Verifikasi keberadaan tabel public.expenses
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'expenses'
    ) INTO v_table_exists;

    IF NOT v_table_exists THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Tabel public.expenses tidak ditemukan!';
    END IF;

    -- 2. Verifikasi 5 kolom wajib (id, created_at, title, amount, user_id)
    SELECT COUNT(*) INTO v_col_count
    FROM information_schema.columns
    WHERE table_schema = 'public' 
      AND table_name = 'expenses'
      AND column_name IN ('id', 'created_at', 'title', 'amount', 'user_id');

    IF v_col_count <> 5 THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Jumlah kolom yang cocok hanya %, seharusnya 5 (id, created_at, title, amount, user_id)!', v_col_count;
    END IF;

    -- 3. Verifikasi tipe dan sifat nullable kolom user_id
    SELECT data_type, is_nullable INTO v_user_id_type, v_user_id_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' 
      AND table_name = 'expenses' 
      AND column_name = 'user_id';

    IF v_user_id_type <> 'uuid' THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Kolom user_id bertipe %, seharusnya uuid!', v_user_id_type;
    END IF;

    IF v_user_id_nullable <> 'YES' THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Kolom user_id is_nullable = %, seharusnya YES sebelum backfill!', v_user_id_nullable;
    END IF;

    -- 4. Verifikasi Primary Key dan Foreign Key awal
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_schema = 'public' AND table_name = 'expenses' 
          AND constraint_name = 'expenses_pkey' AND constraint_type = 'PRIMARY KEY'
    ) INTO v_pkey_exists;

    IF NOT v_pkey_exists THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Primary Key expenses_pkey tidak ditemukan!';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_schema = 'public' AND table_name = 'expenses' 
          AND constraint_name = 'expenses_user_id_fkey' AND constraint_type = 'FOREIGN KEY'
    ) INTO v_fkey_exists;

    IF NOT v_fkey_exists THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Foreign Key expenses_user_id_fkey tidak ditemukan!';
    END IF;

    -- 5. Verifikasi status RLS tabel
    SELECT relrowsecurity INTO v_rls_active
    FROM pg_class
    WHERE relname = 'expenses' AND relnamespace = 'public'::regnamespace;

    IF NOT v_rls_active THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: RLS pada public.expenses tidak aktif (relrowsecurity = false)!';
    END IF;

    -- 6. Verifikasi keberadaan 8 policy warisan awal
    SELECT COUNT(*) INTO v_policy_count
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'expenses'
      AND policyname IN (
        'Strict isolated select',
        'Strict isolated insert',
        'Strict isolated update',
        'Strict isolated delete',
        'Expenses Strict Select',
        'Expenses Strict Insert',
        'Expenses Strict Update',
        'Expenses Strict Delete'
      );

    IF v_policy_count <> 8 THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Ditemukan % dari 8 policy awal yang diharapkan!', v_policy_count;
    END IF;

    -- 7. Verifikasi fungsi get_expense_stats dan sifat SECURITY DEFINER awalnya
    SELECT prosecdef INTO v_proc_secdef
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'get_expense_stats';

    IF v_proc_secdef IS NULL THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Fungsi public.get_expense_stats tidak ditemukan!';
    END IF;

    IF NOT v_proc_secdef THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Fungsi get_expense_stats awal seharusnya berstatus SECURITY DEFINER (prosecdef = true)!';
    END IF;

    -- 8. Verifikasi sequence public.expenses_id_seq
    SELECT EXISTS (
        SELECT 1 FROM pg_class
        WHERE relkind = 'S' AND relnamespace = 'public'::regnamespace AND relname = 'expenses_id_seq'
    ) INTO v_seq_exists;

    IF NOT v_seq_exists THEN
        RAISE EXCEPTION 'PRECHECK GAGAL: Sequence public.expenses_id_seq tidak ditemukan!';
    END IF;

    -- 9. Verifikasi izin awal role anon (konfirmasi status celah yang akan ditutup)
    SELECT EXISTS (
        SELECT 1 FROM information_schema.role_table_grants
        WHERE grantee = 'anon' AND table_schema = 'public' 
          AND table_name = 'expenses' AND privilege_type = 'TRUNCATE'
    ) INTO v_anon_has_truncate;

    IF NOT v_anon_has_truncate THEN
        RAISE NOTICE 'Catatan: Izin TRUNCATE untuk anon sudah tidak ada atau telah dibatasi.';
    END IF;

    -- 10. Audit jumlah baris
    SELECT COUNT(*), COUNT(*) FILTER (WHERE user_id IS NULL)
    INTO v_current_rows, v_null_user_rows
    FROM public.expenses;

    RAISE NOTICE 'Precheck PASSED: Keadaan skema sesuai dengan baseline INTROSPECTION_JSON_PROD.';
    RAISE NOTICE 'Total baris saat ini: %, Baris dengan user_id NULL: %.', v_current_rows, v_null_user_rows;
END $$;
