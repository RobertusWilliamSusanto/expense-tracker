-- ============================================================================
-- 02_backfill.sql: Pengisian Nilai user_id yang Kosong (Backfill Transaksi Lawas)
-- ============================================================================
-- Sifat: MUTASI DATA (Idempoten terhadap baris yang sudah terisi)
-- Prasyarat: Akun owner WAJIB sudah terdaftar di auth.users sebelum skrip dijalankan.
--
-- TARGET UUID:
-- - Sandbox: '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid
-- - Produksi: Ganti nilai v_target_owner_uuid dengan UUID user owner produksi Anda.

BEGIN;

DO $$
DECLARE
    -- ========================================================================
    -- PENGATURAN TARGET OWNER UUID:
    -- Untuk Sandbox: sudah terisi UUID sandbox.
    -- Untuk Produksi: ganti nilai di bawah dengan UUID owner produksi yang sah.
    -- ========================================================================
    v_target_owner_uuid uuid := '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid;

    v_user_exists boolean;
    v_total_before bigint;
    v_null_before bigint;
    v_total_after bigint;
    v_null_after bigint;
    v_updated_count bigint;
BEGIN
    RAISE NOTICE 'Memulai proses backfill user_id pada public.expenses...';

    -- 1. Verifikasi bahwa target UUID tidak null/kosong
    IF v_target_owner_uuid IS NULL OR v_target_owner_uuid = '00000000-0000-0000-0000-000000000000'::uuid THEN
        RAISE EXCEPTION 'BACKFILL GAGAL: v_target_owner_uuid belum diisi dengan UUID yang valid!';
    END IF;

    -- 2. Verifikasi keberadaan target user di auth.users
    SELECT EXISTS (
        SELECT 1 FROM auth.users WHERE id = v_target_owner_uuid
    ) INTO v_user_exists;

    IF NOT v_user_exists THEN
        RAISE EXCEPTION 'BACKFILL GAGAL: UUID % tidak ditemukan di tabel auth.users! Pastikan user owner telah dibuat di dashboard/auth.', v_target_owner_uuid;
    END IF;

    -- 3. Catat statistik sebelum backfill
    SELECT COUNT(*), COUNT(*) FILTER (WHERE user_id IS NULL)
    INTO v_total_before, v_null_before
    FROM public.expenses;

    RAISE NOTICE 'Statistik sebelum backfill: Total = % baris, user_id NULL = % baris.', v_total_before, v_null_before;

    IF v_null_before = 0 THEN
        RAISE NOTICE 'Tidak ada baris dengan user_id NULL. Backfill dilewati.';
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
        RAISE EXCEPTION 'BACKFILL GAGAL: Terjadi anomali jumlah baris total (Sebelum: %, Sesudah: %)!', v_total_before, v_total_after;
    END IF;

    IF v_null_after > 0 THEN
        RAISE EXCEPTION 'BACKFILL GAGAL: Masih tersisa % baris dengan user_id NULL!', v_null_after;
    END IF;

    IF v_updated_count <> v_null_before THEN
        RAISE EXCEPTION 'BACKFILL GAGAL: Jumlah baris yang ter-update (%) tidak sama dengan jumlah baris NULL sebelum mutasi (%)!', v_updated_count, v_null_before;
    END IF;

    RAISE NOTICE 'BACKFILL SUKSES: Berhasil mengaitkan % baris ke owner UUID %.', v_updated_count, v_target_owner_uuid;
    RAISE NOTICE 'Statistik akhir: Total baris = %, Sisa baris NULL = %.', v_total_after, v_null_after;
END $$;

COMMIT;
