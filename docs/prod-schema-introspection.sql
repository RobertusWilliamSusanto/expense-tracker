-- ==============================================================================
-- BERKAS INTROSPEKSI SKEMA PRODUKSI (READ-ONLY)
-- ==============================================================================
-- Petunjuk Eksekusi untuk Pengguna:
-- 1. Buka Supabase Dashboard proyek Produksi -> Buka menu SQL Editor.
-- 2. Jalankan query di bawah ini satu per satu (atau per blok nomor).
-- 3. Salin (copy) hasil keluaran tabel dari setiap query.
-- 4. Tempelkan (paste) hasil teks keluaran ke jendela percakapan.
--
-- CATATAN KEAMANAN:
-- - Seluruh query di bawah ini bersifat 100% READ-ONLY (SELECT murni).
-- - Tidak ada query yang mengubah, menghapus, atau memanipulasi data produksi.
-- - Hasil query TIDAK memuat secret, API keys, password hash, atau token sesi.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Kolom Tabel public.expenses (Struktur & Default)
-- ------------------------------------------------------------------------------
select 
    column_name, 
    data_type, 
    is_nullable, 
    column_default 
from information_schema.columns 
where table_schema = 'public' 
  and table_name = 'expenses' 
order by ordinal_position;

-- ------------------------------------------------------------------------------
-- 2. Constraint Tabel public.expenses (PK, FK, CHECK, UNIQUE)
-- ------------------------------------------------------------------------------
select 
    conname, 
    pg_get_constraintdef(oid) 
from pg_constraint 
where conrelid = 'public.expenses'::regclass;

-- ------------------------------------------------------------------------------
-- 3. Status RLS (Row Level Security) Tabel public.expenses
-- ------------------------------------------------------------------------------
select 
    relrowsecurity, 
    relforcerowsecurity 
from pg_class 
where oid = 'public.expenses'::regclass;

-- ------------------------------------------------------------------------------
-- 4. Hak Akses Tabel (Grants untuk anon, authenticated, service_role)
-- ------------------------------------------------------------------------------
select 
    grantee, 
    privilege_type 
from information_schema.role_table_grants 
where table_schema = 'public' 
  and table_name = 'expenses' 
order by grantee, privilege_type;

-- ------------------------------------------------------------------------------
-- 5. Kebijakan RLS (Policies Aktif) pada Tabel public.expenses
-- ------------------------------------------------------------------------------
select 
    policyname, 
    cmd, 
    roles, 
    qual, 
    with_check 
from pg_policies 
where schemaname = 'public' 
  and tablename = 'expenses';

-- ------------------------------------------------------------------------------
-- 6. Definisi Asli Fungsi Statistik get_expense_stats
-- ------------------------------------------------------------------------------
select 
    pg_get_functiondef(p.oid) 
from pg_proc p 
join pg_namespace n on n.oid = p.pronamespace 
where n.nspname = 'public' 
  and p.proname = 'get_expense_stats';

-- ------------------------------------------------------------------------------
-- 7. Izin Eksekusi Fungsi get_expense_stats (SECURITY DEFINER vs INVOKER & Anon)
-- ------------------------------------------------------------------------------
select 
    p.oid::regprocedure, 
    p.prosecdef, 
    has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec 
from pg_proc p 
join pg_namespace n on n.oid = p.pronamespace 
where n.nspname = 'public' 
  and p.proname = 'get_expense_stats';

-- ------------------------------------------------------------------------------
-- 8. Trigger pada Tabel public.expenses (Jika Ada)
-- ------------------------------------------------------------------------------
select 
    tgname, 
    pg_get_triggerdef(oid) 
from pg_trigger 
where tgrelid = 'public.expenses'::regclass 
  and not tgisinternal;

-- ------------------------------------------------------------------------------
-- 9. Publikasi Realtime (Apakah expenses terdaftar di supabase_realtime)
-- ------------------------------------------------------------------------------
select 
    pubname, 
    tablename 
from pg_publication_tables 
where schemaname = 'public' 
  and tablename = 'expenses';

-- ------------------------------------------------------------------------------
-- 10. Sequence Generator ID Tabel public.expenses
-- ------------------------------------------------------------------------------
select pg_get_serial_sequence('public.expenses', 'id');

-- ------------------------------------------------------------------------------
-- 11. Statistik Baris & Sidik Jari Data public.expenses
-- ------------------------------------------------------------------------------
select 
    count(*) as total_rows, 
    sum(amount) as total_amount, 
    min(created_at), 
    max(created_at) 
from public.expenses;

-- ------------------------------------------------------------------------------
-- 12. Jumlah Pengguna Terdaftar pada auth.users
-- ------------------------------------------------------------------------------
select count(*) as jumlah_user from auth.users;
