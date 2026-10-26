-- ============================================================================
-- 02_backfill_sandbox.sql: Pengisian Nilai user_id Kosong di Lingkungan Sandbox
-- ============================================================================
-- Sifat: MUTASI DATA SANDBOX (Idempoten terhadap baris yang sudah terisi)
-- Prasyarat: Akun owner sandbox (35404fc1-6a68-4dac-842c-72e6008ebbb9)
--            WAJIB sudah terdaftar di auth.users sebelum skrip dijalankan.

BEGIN;

DO $$
DECLARE
    v_target_owner_uuid uuid := '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid;

    v_user_exists boolean;
    v_total_before bigint;
    v_null_before bigint;
    v_total_after bigint;
    v_null_after bigint;
    v_updated_count bigint;
BEGIN
    RAISE NOTICE 'Memulai proses backfill user_id di SANDBOX...';

    -- 1. Verifikasi bahwa target UUID tidak null/kosong
    IF v_target_owner_uuid IS NULL OR v_target_owner_uuid = '00000000-0000-0000-0000-000000000000'::uuid THEN
        RAISE EXCEPTION 'BACKFILL SANDBOX GAGAL: v_target_owner_uuid belum diisi dengan UUID yang valid!';
    END IF;

    -- 2. Verifikasi keberadaan target user di auth.users sandbox
    SELECT EXISTS (
        SELECT 1 FROM auth.users WHERE id = v_target_owner_uuid
    ) INTO v_user_exists;

    IF NOT v_user_exists THEN
        RAISE EXCEPTION 'BACKFILL SANDBOX GAGAL: UUID % tidak ditemukan di tabel auth.users sandbox! Pastikan user owner sandbox telah dibuat.', v_target_owner_uuid;
    END IF;

    -- 3. Catat statistik sebelum backfill
    SELECT COUNT(*), COUNT(*) FILTER (WHERE user_id IS NULL)
    INTO v_total_before, v_null_before
    FROM public.expenses;

    RAISE NOTICE 'Statistik sebelum backfill sandbox: Total = % baris, user_id NULL = % baris.', v_total_before, v_null_before;

    IF v_null_before = 0 THEN
        RAISE NOTICE 'Tidak ada baris dengan user_id NULL di sandbox. Backfill dilewati.';
        RETURN;
    END IF;

    -- 4. Jalankan UPDATE backfill
    WITH updated AS (
        UPDATE public.expenses
        SET user_id = v_target_owner_uuid
        WHERE user_id IS NULL
        RETURNING id
    )
    SELECT COUNT(*) INTO v_updated_count FROM updated;

    -- 5. Catat statistik setelah backfill
    SELECT COUNT(*), COUNT(*) FILTER (WHERE user_id IS NULL)
    INTO v_total_after, v_null_after
    FROM public.expenses;

    -- 6. Validasi ketat hasil mutasi
    IF v_total_before <> v_total_after THEN
        RAISE EXCEPTION 'BACKFILL SANDBOX GAGAL: Terjadi anomali jumlah baris total (Sebelum: %, Sesudah: %)!', v_total_before, v_total_after;
    END IF;

    IF v_null_after > 0 THEN
        RAISE EXCEPTION 'BACKFILL SANDBOX GAGAL: Masih tersisa % baris dengan user_id NULL!', v_null_after;
    END IF;

    IF v_updated_count <> v_null_before THEN
        RAISE EXCEPTION 'BACKFILL SANDBOX GAGAL: Jumlah baris yang ter-update (%) tidak sama dengan jumlah baris NULL sebelum mutasi (%)!', v_updated_count, v_null_before;
    END IF;

    RAISE NOTICE 'BACKFILL SANDBOX SUKSES: Berhasil mengaitkan % baris ke owner UUID %.', v_updated_count, v_target_owner_uuid;
    RAISE NOTICE 'Statistik akhir sandbox: Total baris = %, Sisa baris NULL = %.', v_total_after, v_null_after;
END $$;

COMMIT;
