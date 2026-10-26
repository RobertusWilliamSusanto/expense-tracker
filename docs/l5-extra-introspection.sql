-- ============================================================================
-- docs/l5-extra-introspection.sql: Introspeksi Tambahan Skema Produksi
-- ============================================================================
-- Sifat: READ-ONLY (Dijalankan manual oleh pemilik di SQL Editor PRODUKSI)
-- Tujuan: Menjawab kepastian identity column id, ACL sequence, dan ACL fungsi
-- yang tidak tercakup dalam introspeksi awal.

SELECT column_name, is_identity, identity_generation FROM information_schema.columns
  WHERE table_schema='public' AND table_name='expenses' AND column_name='id';

SELECT c.relname, c.relacl::text FROM pg_class c
  WHERE c.relnamespace='public'::regnamespace AND c.relname='expenses_id_seq';

SELECT p.proname, p.proacl::text, p.proowner::regrole::text FROM pg_proc p
  WHERE p.pronamespace='public'::regnamespace AND p.proname='get_expense_stats';
