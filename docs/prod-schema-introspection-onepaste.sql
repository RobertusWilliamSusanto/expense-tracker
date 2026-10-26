-- ==============================================================================
-- INTROSPEKSI SKEMA PRODUKSI SATU-TEMPEL (ONE-PASTE JSON)
-- ==============================================================================
-- Petunjuk Eksekusi untuk Pengguna:
-- 1. Buka Supabase Dashboard proyek Produksi -> Buka menu SQL Editor.
-- 2. Salin dan jalankan SATU blok query SELECT di bawah ini sekaligus.
-- 3. Klik pada sel hasil (kolom "introspection_result"), salin (copy) seluruh teks JSON-nya.
-- 4. Tempelkan (paste) hasil JSON tersebut ke dalam percakapan chat.
--
-- CATATAN KEAMANAN & INTEGRITAS:
-- - 100% READ-ONLY (SELECT murni, tidak ada DDL/DML atau mutasi data).
-- - Hasil JSON TIDAK memuat secret, API keys, password hash, maupun token sesi.
-- - Berkas 12-query lama tetap dipertahankan di docs/prod-schema-introspection.sql.
-- ==============================================================================

SELECT json_build_object(
  'meta', json_build_object(
    'timezone', current_setting('TimeZone'),
    'postgres_version', version(),
    'introspection_timestamp', now()
  ),
  'columns', (
    SELECT coalesce(
      json_agg(
        json_build_object(
          'column_name', column_name,
          'data_type', data_type,
          'is_nullable', is_nullable,
          'column_default', column_default
        ) ORDER BY ordinal_position
      ),
      '[]'::json
    )
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'expenses'
  ),
  'constraints', (
    SELECT coalesce(
      json_agg(
        json_build_object(
          'conname', conname,
          'definition', pg_get_constraintdef(oid)
        )
      ),
      '[]'::json
    )
    FROM pg_constraint
    WHERE conrelid = 'public.expenses'::regclass
  ),
  'rls_status', (
    SELECT json_build_object(
      'relrowsecurity', relrowsecurity,
      'relforcerowsecurity', relforcerowsecurity
    )
    FROM pg_class
    WHERE oid = 'public.expenses'::regclass
  ),
  'grants', (
    SELECT coalesce(
      json_agg(
        json_build_object(
          'grantee', grantee,
          'privilege_type', privilege_type
        ) ORDER BY grantee, privilege_type
      ),
      '[]'::json
    )
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND table_name = 'expenses'
  ),
  'policies', (
    SELECT coalesce(
      json_agg(
        json_build_object(
          'policyname', policyname,
          'cmd', cmd,
          'roles', roles,
          'qual', qual,
          'with_check', with_check
        )
      ),
      '[]'::json
    )
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'expenses'
  ),
  'function_def', (
    SELECT json_build_object(
      'function_name', 'get_expense_stats',
      'definition', pg_get_functiondef(p.oid)
    )
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'get_expense_stats'
  ),
  'function_privileges', (
    SELECT json_build_object(
      'signature', p.oid::regprocedure::text,
      'prosecdef', p.prosecdef,
      'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE')
    )
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'get_expense_stats'
  ),
  'triggers', (
    SELECT coalesce(
      json_agg(
        json_build_object(
          'tgname', tgname,
          'definition', pg_get_triggerdef(oid)
        )
      ),
      '[]'::json
    )
    FROM pg_trigger
    WHERE tgrelid = 'public.expenses'::regclass AND NOT tgisinternal
  ),
  'publications', (
    SELECT coalesce(
      json_agg(
        json_build_object(
          'pubname', pubname,
          'tablename', tablename
        )
      ),
      '[]'::json
    )
    FROM pg_publication_tables
    WHERE schemaname = 'public' AND tablename = 'expenses'
  ),
  'sequence', (
    SELECT pg_get_serial_sequence('public.expenses', 'id')
  ),
  'row_statistics', (
    SELECT json_build_object(
      'total_rows', count(*),
      'total_amount', sum(amount),
      'min_created_at', min(created_at),
      'max_created_at', max(created_at)
    )
    FROM public.expenses
  ),
  'auth_users_count', (
    SELECT count(*) FROM auth.users
  )
) AS introspection_result;
