-- ============================================================================
-- 05b_tz_probe.sql: Probe Diagnostik Hipotesis Bug Zona Waktu get_expense_stats
-- ============================================================================
-- Sifat: READ-ONLY & PENGUJIAN DIAGNOSTIK
-- Mekanisme: Dijalankan dalam blok BEGIN ... ROLLBACK sehingga TIDAK MENINGGALKAN
-- DATA UJI di database sandbox.
--
-- TURUNAN TEORITIS HIPOTESIS BUG (SESI UTC):
-- 1. NOW() AT TIME ZONE 'Asia/Jakarta' menghasilkan timestamp tanpa zona (jam dinding WIB).
-- 2. Pada sesi UTC, nilai ini disimpan ke variabel TIMESTAMPTZ (v_now_wib) sehingga
--    diinterpretasikan sebagai UTC (+7 jam dari jam dinding WIB).
-- 3. DATE_TRUNC('day', v_now_wib) memotong di batas awal hari UTC (00:00 UTC).
-- 4. AT TIME ZONE 'Asia/Jakarta' mengonversi 00:00 UTC menjadi 07:00 WIB tanpa zona.
-- 5. Ketika disimpan kembali ke TIMESTAMPTZ (v_today_start), sesi UTC menganggap 07:00
--    adalah 07:00 UTC (= 14:00 WIB).
-- 6. Batas buggy teoritis = awal hari UTC + 7 jam = 14:00 WIB (14 JAM setelah awal hari
--    WIB yang benar pada 00:00 WIB / 17:00 UTC hari sebelumnya).
--
-- PANDUAN MEMBACA HASIL PENGUJIAN PADA 3 KONDISI:
-- A. Fungsi Asli Produksi (sandbox_00):
--    Menghasilkan MISMATCH pada today_total (dan week/month bila melintasi batas),
--    karena batas awal hari bergeser +14 jam (transaksi sebelum 14:00 WIB tidak terhitung).
-- B. Fungsi Pasca-03 (03_enable_rls.sql):
--    Fungsi sudah berstatus SECURITY INVOKER, namun karena logika waktu belum diubah,
--    hasilnya TETAP MISMATCH jika hipotesis terbukti.
-- C. Fungsi Pasca-03b (03b_fix_stats_timezone.sql):
--    Variabel v_now_wib telah diperbaiki menjadi TIMESTAMP (tanpa zona), sehingga seluruh
--    kolom (today_total, week_total, month_total, grand_total) WAJIB melaporkan status 'OK'.

BEGIN;

DO $$
DECLARE
    v_owner_uuid uuid := '35404fc1-6a68-4dac-842c-72e6008ebbb9'::uuid;

    -- Jam dinding Asia/Jakarta saat ini (tanpa timezone)
    v_wall_now timestamp;
    v_wall_day_start timestamp;
    v_wall_week_start timestamp;
    v_wall_month_start timestamp;

    -- Batas waktu TIMESTAMPTZ yang benar (dikonversi dari jam dinding WIB)
    v_true_today_start timestamptz;
    v_true_week_start timestamptz;
    v_true_month_start timestamptz;

    -- Batas buggy teoritis (+14 jam dari awal hari WIB = 14:00 WIB / 07:00 UTC)
    v_buggy_today_start timestamptz;

    -- Fixture waktu uji relatif terhadap awal hari WIB yang benar
    v_t1_before_today timestamptz;
    v_t2_morning_wib timestamptz;
    v_t3_noon_wib timestamptz;
    v_t4_afternoon_wib timestamptz;

    -- Hasil ekspektasi independen dari fixture
    v_exp_today bigint;
    v_exp_week bigint;
    v_exp_month bigint;
    v_exp_grand bigint;

    -- Prediksi nilai bila bug 14 jam terjadi
    v_pred_buggy_today bigint;

    -- Hasil aktual dari fungsi get_expense_stats
    v_act record;
BEGIN
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'MEMULAI PROBE ZONA WAKTU get_expense_stats (HIPOTESIS GESER 14 JAM)';
    RAISE NOTICE 'Timezone sesi database : %', current_setting('timezone');
    RAISE NOTICE 'Waktu UTC saat ini      : %', now();

    -- 1. Hitung jam dinding WIB (timestamp without time zone)
    v_wall_now := now() AT TIME ZONE 'Asia/Jakarta';
    v_wall_day_start   := date_trunc('day', v_wall_now);
    v_wall_week_start  := date_trunc('week', v_wall_now);
    v_wall_month_start := date_trunc('month', v_wall_now);

    -- Konversi jam dinding ke timestamptz dengan zona Asia/Jakarta yang benar
    v_true_today_start := v_wall_day_start AT TIME ZONE 'Asia/Jakarta';
    v_true_week_start  := v_wall_week_start AT TIME ZONE 'Asia/Jakarta';
    v_true_month_start := v_wall_month_start AT TIME ZONE 'Asia/Jakarta';

    -- Batas buggy teoritis: true today start + 14 jam
    v_buggy_today_start := v_true_today_start + interval '14 hours';

    RAISE NOTICE 'True Batas Awal Hari WIB  (00:00 WIB) : %', v_true_today_start;
    RAISE NOTICE 'Buggy Batas Teoritis (+14 Jam = 14:00 WIB) : %', v_buggy_today_start;

    -- 2. Tentukan 4 titik waktu uji fixture relatif terhadap batas awal hari WIB yang benar
    -- T1: 1 menit sebelum awal hari WIB (Kemarin 23:59 WIB) -> Tidak masuk today
    v_t1_before_today   := v_true_today_start - interval '1 minute';
    -- T2: 30 menit setelah awal hari WIB (Hari ini 00:30 WIB) -> Masuk today benar, HILANG di buggy
    v_t2_morning_wib    := v_true_today_start + interval '30 minutes';
    -- T3: 12 jam setelah awal hari WIB (Hari ini 12:00 WIB)  -> Masuk today benar, HILANG di buggy
    v_t3_noon_wib       := v_true_today_start + interval '12 hours';
    -- T4: 15 jam setelah awal hari WIB (Hari ini 15:00 WIB)  -> Masuk today benar & MASUK di buggy
    v_t4_afternoon_wib  := v_true_today_start + interval '15 hours';

    -- 3. Bersihkan transaksi sementara owner sandbox lalu sisipkan 4 baris fixture uji
    DELETE FROM public.expenses WHERE user_id = v_owner_uuid;

    INSERT INTO public.expenses (created_at, title, amount, user_id) VALUES
    (v_t1_before_today,  'PROBE T1: -1 Menit (23:59 WIB Kemarin)',   10000, v_owner_uuid),
    (v_t2_morning_wib,   'PROBE T2: +30 Menit (00:30 WIB Pagi)',      25000, v_owner_uuid),
    (v_t3_noon_wib,      'PROBE T3: +12 Jam (12:00 WIB Siang)',       50000, v_owner_uuid),
    (v_t4_afternoon_wib, 'PROBE T4: +15 Jam (15:00 WIB Sore)',       100000, v_owner_uuid);

    -- 4. Hitung ekspektasi independen secara dinamis menggunakan batas WIB yang benar
    SELECT 
        COALESCE(SUM(amount) FILTER (WHERE created_at >= v_true_today_start), 0),
        COALESCE(SUM(amount) FILTER (WHERE created_at >= v_true_week_start), 0),
        COALESCE(SUM(amount) FILTER (WHERE created_at >= v_true_month_start), 0),
        COALESCE(SUM(amount), 0)
    INTO v_exp_today, v_exp_week, v_exp_month, v_exp_grand
    FROM public.expenses
    WHERE user_id = v_owner_uuid;

    -- Hitung prediksi jika bug 14 jam terjadi (hanya baris >= v_buggy_today_start)
    SELECT COALESCE(SUM(amount) FILTER (WHERE created_at >= v_buggy_today_start), 0)
    INTO v_pred_buggy_today
    FROM public.expenses
    WHERE user_id = v_owner_uuid;

    -- 5. Jalankan fungsi get_expense_stats di bawah sesi role authenticated
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', v_owner_uuid), true);

    SELECT * INTO v_act FROM public.get_expense_stats(v_owner_uuid);

    -- 6. Tampilkan dan bandingkan hasil per kolom
    RAISE NOTICE '--------------------------------------------------------------------';
    RAISE NOTICE 'HASIL PEMBANDINGAN INDEPENDEN VS AKTUAL:';

    IF v_act.today_total = v_exp_today THEN
        RAISE NOTICE '  today_total : OK (Rp %)', v_act.today_total;
    ELSE
        RAISE NOTICE '  today_total : MISMATCH (Aktual: Rp %, Ekspektasi: Rp %, Selisih: Rp %)',
                     v_act.today_total, v_exp_today, (v_exp_today - v_act.today_total);
    END IF;

    IF v_act.week_total = v_exp_week THEN
        RAISE NOTICE '  week_total  : OK (Rp %)', v_act.week_total;
    ELSE
        RAISE NOTICE '  week_total  : MISMATCH (Aktual: Rp %, Ekspektasi: Rp %, Selisih: Rp %)',
                     v_act.week_total, v_exp_week, (v_exp_week - v_act.week_total);
    END IF;

    IF v_act.month_total = v_exp_month THEN
        RAISE NOTICE '  month_total : OK (Rp %)', v_act.month_total;
    ELSE
        RAISE NOTICE '  month_total : MISMATCH (Aktual: Rp %, Ekspektasi: Rp %, Selisih: Rp %)',
                     v_act.month_total, v_exp_month, (v_exp_month - v_act.month_total);
    END IF;

    IF v_act.grand_total = v_exp_grand THEN
        RAISE NOTICE '  grand_total : OK (Rp %)', v_act.grand_total;
    ELSE
        RAISE NOTICE '  grand_total : MISMATCH (Aktual: Rp %, Ekspektasi: Rp %, Selisih: Rp %)',
                     v_act.grand_total, v_exp_grand, (v_exp_grand - v_act.grand_total);
    END IF;

    RAISE NOTICE '--------------------------------------------------------------------';
    RAISE NOTICE 'ANALISIS PREDIKSI BUG TEORITIS 14 JAM:';
    RAISE NOTICE '  Ekspektasi today_total yang benar : Rp % (T2 + T3 + T4)', v_exp_today;
    RAISE NOTICE '  Prediksi today_total jika bug 14h : Rp % (Hanya T4)', v_pred_buggy_today;
    RAISE NOTICE '  Nilai aktual get_expense_stats    : Rp %', v_act.today_total;

    IF v_act.today_total = v_exp_today THEN
        RAISE NOTICE 'KESIMPULAN: FUNGSI BEKERJA BENAR (Tidak ada pergeseran 14 jam).';
        RAISE NOTICE 'Tindakan: 03b_fix_stats_timezone.sql TIDAK PERLU dijalankan.';
    ELSIF v_act.today_total = v_pred_buggy_today THEN
        RAISE NOTICE 'KESIMPULAN: BUG PERGESERAN 14 JAM TERBUKTI!';
        RAISE NOTICE 'T2 (+30m) dan T3 (+12h) hilang karena batas hari bergeser ke 14:00 WIB.';
        RAISE NOTICE 'Tindakan: Jalankan db/migrations-draft/03b_fix_stats_timezone.sql!';
    ELSE
        RAISE NOTICE 'KESIMPULAN: Terjadi anomali di luar prediksi matematis! Periksa zona waktu sesi.';
    END IF;
    RAISE NOTICE '====================================================================';
END $$;

ROLLBACK; -- Pastikan sesi pengujian di-rollback tanpa meninggalkan data fiktif probe
