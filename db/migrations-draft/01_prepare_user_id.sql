-- ============================================================================
-- 01_prepare_user_id.sql: Penambahan Indeks pada Kolom user_id
-- ============================================================================
-- Status: ADITIF & ZERO-DOWNTIME
-- Berdasarkan INTROSPECTION_JSON_PROD: Kolom user_id SUDAH ADA (nullable uuid).
-- Oleh karena itu, skrip ini TIDAK menjalankan 'ADD COLUMN' dan TIDAK
-- menetapkan 'SET NOT NULL' (penetapan NOT NULL dilakukan pada langkah 03
-- setelah seluruh baris lawas berhasil di-backfill pada langkah 02).
--
-- Tujuan: Menambahkan B-tree index pada user_id untuk mengoptimalkan evaluasi
-- policy RLS (auth.uid() = user_id) pada setiap kueri baca dan tulis.

BEGIN;

-- 1. Buat indeks pada user_id
CREATE INDEX expenses_user_id_idx ON public.expenses (user_id);

-- 2. Verifikasi pembuatan indeks
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE schemaname = 'public' 
          AND tablename = 'expenses' 
          AND indexname = 'expenses_user_id_idx'
    ) THEN
        RAISE EXCEPTION 'MIGRASI 01 GAGAL: Indeks expenses_user_id_idx tidak berhasil dibuat!';
    END IF;

    RAISE NOTICE 'MIGRASI 01 SUKSES: Indeks expenses_user_id_idx berhasil dipasang.';
END $$;

COMMIT;
