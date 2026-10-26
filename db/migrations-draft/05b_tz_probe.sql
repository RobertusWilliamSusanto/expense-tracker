-- ============================================================================
-- 05b_tz_probe.sql: Probe Pengujian Hipotesis Bug Zona Waktu get_expense_stats
-- ============================================================================
-- Sifat: READ-ONLY & PENGUJIAN DIAGNOSTIK
-- Mekanisme: Dijalankan dalam blok BEGIN ... ROLLBACK sehingga TIDAK MENINGGALKAN
-- DATA UJI di database sandbox.
--
-- TUJUAN PENGUJIAN:
-- Membuktikan apakah fungsi get_expense_stats asli yang terpasang di database
-- memiliki bug koersi zona waktu akibat deklarasi 'v_now_wib TIMESTAMPTZ'.
--
-- HIPOTESIS BUG:
-- Jika sesi berjalan di UTC (standar Supabase):
-- 1. True Awal Hari WIB: DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta' [timestamp]) AT TIME ZONE 'Asia/Jakarta'
--    Misalnya untuk tanggal berjalan, batas adalah jam 00:00:00 WIB (17:00:00 UTC hari sebelumnya).
-- 2. Buggy Awal Hari WIB: Jika variabel penampung bertipe TIMESTAMPTZ, nilai jam dinding WIB
--    dikoersi sebagai UTC sehingga batas awal hari bergeser 7 jam menjadi jam 07:00:00 WIB (00:00:00 UTC).
--    Akibatnya, transaksi yang terjadi antara 00:00 WIB dan 06:59 WIB TIDAK terhitung di 'today_total'!

BEGIN;

DO $$
DECLARE
    v_owner_uuid uuid := '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid;

    -- Hitung batas Waktu Indonesia Barat (WIB) yang benar secara matematis
    v_true_wib_wall timestamp;
    v_true_today_start timestamptz;
    v_true_week_start timestamptz;
    v_true_month_start timestamptz;

    -- Waktu transaksi uji relatif terhadap batas WIB hari ini
    v_t1_before_today timestamptz;
    v_t2_early_morning_wib timestamptz;
    v_t3_after_morning_wib timestamptz;

    v_rec record;
BEGIN
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'MEMULAI PROBE ZONA WAKTU get_expense_stats...';
    RAISE NOTICE 'Timezone sesi saat ini: %', current_setting('timezone');
    RAISE NOTICE 'Waktu UTC saat ini: %', now();

    -- 1. Hitung titik acuan kalender Asia/Jakarta yang benar
    v_true_wib_wall := now() AT TIME ZONE 'Asia/Jakarta';
    v_true_today_start := date_trunc('day', v_true_wib_wall) AT TIME ZONE 'Asia/Jakarta';
    v_true_week_start := date_trunc('week', v_true_wib_wall) AT TIME ZONE 'Asia/Jakarta';
    v_true_month_start := date_trunc('month', v_true_wib_wall) AT TIME ZONE 'Asia/Jakarta';

    RAISE NOTICE 'True Batas Awal Hari WIB (00:00:00 WIB): %', v_true_today_start;

    -- T1: 1 menit sebelum tengah malam WIB (23:59:00 WIB kemarin)
    v_t1_before_today := v_true_today_start - interval '1 minute';
    -- T2: 30 menit setelah tengah malam WIB (00:30:00 WIB dini hari tadi - KASUS KRITIS)
    v_t2_early_morning_wib := v_true_today_start + interval '30 minutes';
    -- T3: Siang hari WIB (12:00:00 WIB hari ini)
    v_t3_after_morning_wib := v_true_today_start + interval '12 hours';

    -- 2. Bersihkan data sementara dan sisipkan fixture uji relatif untuk owner
    -- (Aman karena seluruh blok ini di-ROLLBACK di akhir skrip)
    DELETE FROM public.expenses WHERE user_id = v_owner_uuid;

    -- Baris T1: Kemarin malam (Harus TIDAK masuk today_total)
    INSERT INTO public.expenses (created_at, title, amount, user_id)
    VALUES (v_t1_before_today, 'PROBE T1: 23:59 WIB Kemarin', 10000, v_owner_uuid);

    -- Baris T2: Dini hari WIB (HARUS MASUK today_total jika benar; TIDAK MASUK jika bug 7 jam terjadi)
    INSERT INTO public.expenses (created_at, title, amount, user_id)
    VALUES (v_t2_early_morning_wib, 'PROBE T2: 00:30 WIB Dini Hari Tadi', 25000, v_owner_uuid);

    -- Baris T3: Siang hari WIB (Pasti masuk today_total di kedua varian)
    INSERT INTO public.expenses (created_at, title, amount, user_id)
    VALUES (v_t3_after_morning_wib, 'PROBE T3: 12:00 WIB Siang Hari Ini', 50000, v_owner_uuid);

    -- 3. Set konteks sesi Supabase Auth ke UUID Owner Sandbox
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_owner_uuid), true);

    -- 4. Panggil fungsi get_expense_stats yang saat ini terpasang di database
    SELECT * INTO v_rec FROM public.get_expense_stats(v_owner_uuid);

    RAISE NOTICE '--------------------------------------------------------------------';
    RAISE NOTICE 'HASIL PEMANGGILAN get_expense_stats SAAT INI:';
    RAISE NOTICE '  today_total : Rp %', v_rec.today_total;
    RAISE NOTICE '  week_total  : Rp %', v_rec.week_total;
    RAISE NOTICE '  month_total : Rp %', v_rec.month_total;
    RAISE NOTICE '  grand_total : Rp %', v_rec.grand_total;
    RAISE NOTICE '--------------------------------------------------------------------';
    RAISE NOTICE 'ANALISIS HASIL:';
    RAISE NOTICE '  Grand Total seharusnya : Rp 85000 (10000 + 25000 + 50000)';
    RAISE NOTICE '  Today Total yang BENAR : Rp 75000 (25000 dini hari + 50000 siang)';
    RAISE NOTICE '  Today Total jika BUG   : Rp 50000 (hanya 50000 siang; 25000 dini hari HILANG!)';
    RAISE NOTICE '--------------------------------------------------------------------';

    IF v_rec.today_total = 75000 THEN
        RAISE NOTICE 'KESIMPULAN: FUNGSI BEKERJA BENAR (Logika WIB akurat, TIDAK ADA BUG).';
        RAISE NOTICE 'Tindakan: TIDAK PERLU menjalankan 03b_fix_stats_timezone.sql.';
    ELSIF v_rec.today_total = 50000 THEN
        RAISE NOTICE 'KESIMPULAN: BUG TERBUKTI! Transaksi dini hari (00:30 WIB) tidak terhitung di today_total.';
        RAISE NOTICE 'Penyebab: Pergeseran batas waktu +7 jam akibat koersi variabel TIMESTAMPTZ.';
        RAISE NOTICE 'Tindakan: Jalankan db/migrations-draft/03b_fix_stats_timezone.sql untuk memperbaiki!';
    ELSE
        RAISE NOTICE 'KESIMPULAN: Hasil di luar dugaan (%)! Periksa data uji.', v_rec.today_total;
    END IF;
    RAISE NOTICE '====================================================================';
END $$;

ROLLBACK; -- Membatalkan seluruh mutasi data fixture pengujian
