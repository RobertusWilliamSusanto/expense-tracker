-- ============================================================================
-- 02_backfill_prod.sql: Pengisian Nilai user_id Kosong di Database PRODUKSI
-- ============================================================================
-- Sifat: MUTASI DATA PRODUKSI (Idempoten terhadap baris yang sudah terisi)
-- Prasyarat:
-- 1. Akun owner produksi telah dibuat di Supabase Auth (Authentication > Users).
-- 2. Ganti nilai teks '__ISI_OWNER_UUID_PROD__' di bawah dengan User UID hasil
--    pembuatan akun owner produksi tersebut.
-- 3. Jika nilai tidak diganti, skrip akan sengaja GAGAL pada saat parsing UUID.

BEGIN;

DO $$
DECLARE
    -- ========================================================================
    -- PENGATURAN OWNER PRODUKSI & MODE EKSEKUSI:
    -- ========================================================================
    -- v_mode:
    --   'first' : Validasi ketat baseline awal (harus persis 75 baris & Rp 4.728.100).
    --   'rerun' : Validasi pertumbuhan (total_before >= 75), mentoleransi transaksi baru
    --             yang masuk antara backfill awal dan penerapan RLS (03).
    v_mode text := 'first';

    -- Nilai default ini SENGAJA gagal konversi ke UUID agar skrip tidak bisa
    -- berjalan tanpa input eksplisit pemilik. Ganti dengan UUID owner produksi Anda:
    v_raw_owner_uuid text := '__ISI_OWNER_UUID_PROD__';
    v_target_owner_uuid uuid;

    -- Nilai kontrol dasar dari INTROSPECTION_JSON_PROD:
    -- Sesuaikan jika ada transaksi baru yang masuk antara waktu introspeksi dan rilis!
    v_expected_rows bigint := 75;
    v_expected_total bigint := 4728100;

    v_user_exists boolean;
    v_total_before bigint;
    v_total_amount_before bigint;
    v_null_before bigint;
    v_total_after bigint;
    v_null_after bigint;
    v_updated_count bigint;
BEGIN
    RAISE NOTICE 'Memulai proses backfill user_id di database PRODUKSI (mode: %)...', v_mode;

    -- 0. Validasi nilai v_mode
    IF v_mode NOT IN ('first', 'rerun') THEN
        RAISE EXCEPTION 'BACKFILL PROD GAGAL: Nilai v_mode "%" tidak sah! Gunakan ''first'' atau ''rerun''.', v_mode;
    END IF;

    -- 1. Validasi konversi teks placeholder ke tipe UUID
    BEGIN
        v_target_owner_uuid := v_raw_owner_uuid::uuid;
    EXCEPTION WHEN OTHERS THEN
        RAISE EXCEPTION 'BACKFILL PROD GAGAL: v_raw_owner_uuid masih bernilai placeholder "%". Ganti dengan UUID owner produksi yang sah!', v_raw_owner_uuid;
    END;

    IF v_target_owner_uuid IS NULL OR v_target_owner_uuid = '00000000-0000-0000-0000-000000000000'::uuid THEN
        RAISE EXCEPTION 'BACKFILL PROD GAGAL: UUID target bernilai NULL atau Nil UUID!';
    END IF;

    -- 2. Verifikasi keberadaan target user di auth.users produksi
    SELECT EXISTS (
        SELECT 1 FROM auth.users WHERE id = v_target_owner_uuid
    ) INTO v_user_exists;

    IF NOT v_user_exists THEN
        RAISE EXCEPTION 'BACKFILL PROD GAGAL: UUID % tidak ditemukan di tabel auth.users produksi! Pastikan akun owner sudah dibuat.', v_target_owner_uuid;
    END IF;

    -- 3. Catat dan validasi statistik sebelum backfill terhadap angka kontrol
    SELECT COUNT(*), COALESCE(SUM(amount), 0), COUNT(*) FILTER (WHERE user_id IS NULL)
    INTO v_total_before, v_total_amount_before, v_null_before
    FROM public.expenses;

    RAISE NOTICE 'Statistik sebelum backfill produksi: Total = % baris, Nilai = Rp %, user_id NULL = % baris.', 
                 v_total_before, v_total_amount_before, v_null_before;

    IF v_mode = 'first' THEN
        IF v_total_before <> v_expected_rows THEN
            RAISE EXCEPTION 'BACKFILL PROD GAGAL (mode first): Jumlah baris produksi saat ini (%) tidak cocok dengan baseline introspeksi (%). Jika menjalankan ulang setelah transaksi baru masuk, ubah v_mode := ''rerun''!', 
                            v_total_before, v_expected_rows;
        END IF;

        IF v_total_amount_before <> v_expected_total THEN
            RAISE EXCEPTION 'BACKFILL PROD GAGAL (mode first): Total amount produksi saat ini (%) tidak cocok dengan baseline introspeksi (%). Jika menjalankan ulang setelah transaksi baru masuk, ubah v_mode := ''rerun''!', 
                            v_total_amount_before, v_expected_total;
        END IF;
    ELSIF v_mode = 'rerun' THEN
        IF v_total_before < v_expected_rows THEN
            RAISE EXCEPTION 'BACKFILL PROD GAGAL (mode rerun): Total baris produksi saat ini (%) kurang dari baseline minimal (%)!', 
                            v_total_before, v_expected_rows;
        END IF;

        RAISE NOTICE 'Mode rerun aktif: Baseline awal % baris (Rp %), saat ini % baris (tambahan: % baris, total akumulasi: Rp %).',
                     v_expected_rows, v_expected_total, v_total_before, (v_total_before - v_expected_rows), v_total_amount_before;
    END IF;

    IF v_null_before = 0 THEN
        RAISE NOTICE 'Tidak ada baris dengan user_id NULL di produksi. Seluruh data sudah terkait. Backfill dilewati.';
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
        RAISE EXCEPTION 'BACKFILL PROD GAGAL: Anomali jumlah baris total (Sebelum: %, Sesudah: %)!', v_total_before, v_total_after;
    END IF;

    IF v_null_after > 0 THEN
        RAISE EXCEPTION 'BACKFILL PROD GAGAL: Masih tersisa % baris dengan user_id NULL!', v_null_after;
    END IF;

    IF v_updated_count <> v_null_before THEN
        RAISE EXCEPTION 'BACKFILL PROD GAGAL: Baris yang ter-update (%) tidak sama dengan baris NULL sebelum mutasi (%)!', v_updated_count, v_null_before;
    END IF;

    RAISE NOTICE 'BACKFILL PROD SUKSES: Berhasil mengaitkan % baris ke owner produksi UUID %.', v_updated_count, v_target_owner_uuid;
    RAISE NOTICE 'Statistik akhir produksi: Total baris = %, Sisa baris NULL = 0.', v_total_after;
END $$;

COMMIT;
