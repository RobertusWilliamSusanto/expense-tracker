import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  LocalExpenseRepository,
  DEMO_STORAGE_KEY,
  FICTITIOUS_DEMO_SEED,
  FICTITIOUS_TITLE_ALLOWLIST,
  MAX_DEMO_ITEMS,
} from "@/lib/demo/local-expense-repository";

describe("LocalExpenseRepository", () => {
  let mockStorage: Record<string, string> = {};
  let storageThrowError: Error | null = null;

  beforeEach(() => {
    mockStorage = {};
    storageThrowError = null;

    const fakeLocalStorage = {
      getItem: vi.fn((key: string) => {
        if (storageThrowError) throw storageThrowError;
        return mockStorage[key] ?? null;
      }),
      setItem: vi.fn((key: string, value: string) => {
        if (storageThrowError) throw storageThrowError;
        mockStorage[key] = value;
      }),
      removeItem: vi.fn((key: string) => {
        if (storageThrowError) throw storageThrowError;
        delete mockStorage[key];
      }),
      clear: vi.fn(() => {
        if (storageThrowError) throw storageThrowError;
        mockStorage = {};
      }),
      length: 0,
      key: vi.fn(),
    };

    vi.stubGlobal("window", {
      localStorage: fakeLocalStorage,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // (3) Seed fiktif (allowlist judul, tidak ada data asli)
  it("3. seed fiktif: memastikan seluruh judul awal berasal dari allowlist dan bebas data asli", async () => {
    const repo = new LocalExpenseRepository();
    const result = await repo.list();

    expect(result.ok).toBe(true);
    expect(result.data).toBeDefined();
    expect(result.data?.length).toBe(FICTITIOUS_DEMO_SEED.length);

    for (const item of result.data ?? []) {
      expect(FICTITIOUS_TITLE_ALLOWLIST).toContain(item.title);
      expect(item.user_id).toBe("demo-user");
      expect(item.amount).toBeGreaterThan(0);
    }
  });

  // (4) ID unik
  it("4. id unik: menjamin setiap transaksi baru mendapatkan ID bilangan bulat positif yang unik", async () => {
    const repo = new LocalExpenseRepository();
    const idSet = new Set<number>();

    const initialList = await repo.list();
    for (const item of initialList.data ?? []) {
      expect(idSet.has(item.id)).toBe(false);
      idSet.add(item.id);
    }

    // Tambah 5 item beruntun
    for (let i = 1; i <= 5; i++) {
      const res = await repo.create({ title: `Item Uji ${i}`, amount: 10000 * i });
      expect(res.ok).toBe(true);
      const newId = res.data!.id;
      expect(idSet.has(newId)).toBe(false);
      idSet.add(newId);
    }
  });

  // (1) Baca raw localStorage dengan kunci LITERAL 'betpay_demo_expenses_v1' setelah create
  it("1. kunci literal: membaca raw localStorage dengan kunci literal 'betpay_demo_expenses_v1' setelah operasi create", async () => {
    const repo = new LocalExpenseRepository();
    const res = await repo.create({ title: "Kopi Hitam Literal", amount: 18000 });
    expect(res.ok).toBe(true);

    // Verifikasi membaca langsung ke mockStorage dengan string LITERAL
    const rawData = mockStorage["betpay_demo_expenses_v1"];
    expect(rawData).toBeDefined();

    const parsed = JSON.parse(rawData);
    expect(Array.isArray(parsed)).toBe(true);
    const itemInStorage = parsed.find((i: { title: string }) => i.title === "Kopi Hitam Literal");
    expect(itemInStorage).toBeDefined();
    expect(itemInStorage.amount).toBe(18000);
  });

  // (2) Spy fetch/WebSocket/XMLHttpRequest/sendBeacon = 0 selama CRUD+reset
  it("2. nol jaringan: memastikan fetch, WebSocket, XMLHttpRequest, dan sendBeacon NOL kali dipanggil", async () => {
    const fetchSpy = vi.fn();
    const wsSpy = vi.fn();
    const xhrSpy = vi.fn();
    const beaconSpy = vi.fn();

    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("WebSocket", wsSpy);
    vi.stubGlobal("XMLHttpRequest", xhrSpy);
    vi.stubGlobal("navigator", { sendBeacon: beaconSpy });

    const repo = new LocalExpenseRepository();

    // Jalankan seluruh alur CRUD + Stats + Reset
    const listRes = await repo.list();
    expect(listRes.ok).toBe(true);

    const createRes = await repo.create({ title: "Uji Jaringan Murni", amount: 25000 });
    expect(createRes.ok).toBe(true);

    const updateRes = await repo.update(createRes.data!.id, {
      title: "Uji Jaringan Diedit",
      amount: 30000,
    });
    expect(updateRes.ok).toBe(true);

    const statsRes = await repo.getStats();
    expect(statsRes.ok).toBe(true);

    const deleteRes = await repo.delete(createRes.data!.id);
    expect(deleteRes.ok).toBe(true);

    const resetRes = await repo.resetDemo();
    expect(resetRes.ok).toBe(true);

    // Penegasan bahwa tidak ada satu pun panggilan jaringan terjadi
    expect(fetchSpy).toHaveBeenCalledTimes(0);
    expect(wsSpy).toHaveBeenCalledTimes(0);
    expect(xhrSpy).toHaveBeenCalledTimes(0);
    expect(beaconSpy).toHaveBeenCalledTimes(0);
  });

  // (5) Data rusak / skema salah / array > 200 ditolak dan diganti seed
  it("5. data rusak / skema salah / array > 200: menolak data tidak valid dan mengganti dengan seed fiktif", async () => {
    // Skenario A: Data JSON rusak (syntax error)
    mockStorage["betpay_demo_expenses_v1"] = "{corrupted json syntax;;";
    const repoCorrupted = new LocalExpenseRepository();
    const listA = await repoCorrupted.list();
    expect(listA.data?.length).toBe(FICTITIOUS_DEMO_SEED.length);

    // Skenario B: Skema salah (elemen bukan objek valid / tipe data rusak)
    mockStorage["betpay_demo_expenses_v1"] = JSON.stringify([
      { id: "bukan-angka", title: 12345, amount: "tidak-valid" },
    ]);
    const repoInvalidSchema = new LocalExpenseRepository();
    const listB = await repoInvalidSchema.list();
    expect(listB.data?.length).toBe(FICTITIOUS_DEMO_SEED.length);
    expect(listB.data?.[0].title).toBe(FICTITIOUS_DEMO_SEED[0].title);

    // Skenario C: Ukuran array melebihi batas > 200
    const hugeArray = Array.from({ length: MAX_DEMO_ITEMS + 10 }, (_, i) => ({
      id: i + 1,
      title: `Item Overflow ${i}`,
      amount: 1000,
      created_at: new Date().toISOString(),
      user_id: "demo-user",
    }));
    mockStorage["betpay_demo_expenses_v1"] = JSON.stringify(hugeArray);

    const repoOverflow = new LocalExpenseRepository();
    const listC = await repoOverflow.list();
    expect(listC.data?.length).toBe(FICTITIOUS_DEMO_SEED.length);
  });

  // (6) localStorage penuh / terblokir tidak membuat crash
  it("6. storage penuh/terblokir: kesalahan QuotaExceededError atau SecurityError tidak membuat crash", async () => {
    // Inisialisasi repo dalam kondisi normal
    const repo = new LocalExpenseRepository();

    // Simulasikan storage melempar QuotaExceededError pada operasi penulisan
    storageThrowError = new Error("QuotaExceededError: DOM Exception 22");

    // Operasi create, update, delete, reset TIDAK boleh melempar exception
    await expect(repo.create({ title: "Item Saat Storage Penuh", amount: 50000 })).resolves.not.toThrow();

    const listRes = await repo.list();
    expect(listRes.ok).toBe(true);
    expect(listRes.data?.some((i) => i.title === "Item Saat Storage Penuh")).toBe(true);

    // Simulasikan SecurityError (misal cookies/storage dinonaktifkan di browser)
    storageThrowError = new Error("SecurityError: Access is denied for this document");
    await expect(repo.resetDemo()).resolves.not.toThrow();
  });

  it("menjalankan alur CRUD demo secara utuh dan konsisten", async () => {
    const repo = new LocalExpenseRepository();

    // 1. Create
    const createRes = await repo.create({
      title: "Snack Pisang Goreng (Demo)",
      amount: 15000,
    });
    expect(createRes.ok).toBe(true);
    expect(createRes.data?.id).toBeDefined();
    expect(createRes.data?.title).toBe("Snack Pisang Goreng (Demo)");

    const createdId = createRes.data!.id;

    // 2. Update
    const updateRes = await repo.update(createdId, {
      title: "Snack Pisang Bakar Keju (Demo)",
      amount: 20000,
    });
    expect(updateRes.ok).toBe(true);
    expect(updateRes.data?.title).toBe("Snack Pisang Bakar Keju (Demo)");

    // 3. Delete
    const deleteRes = await repo.delete(createdId);
    expect(deleteRes.ok).toBe(true);

    const listAfterDelete = await repo.list();
    const foundDeleted = listAfterDelete.data?.find((i) => i.id === createdId);
    expect(foundDeleted).toBeUndefined();
  });

  it("menolak input tidak valid dengan kode VALIDATION_ERROR dan ID fiktif dengan NOT_FOUND", async () => {
    const repo = new LocalExpenseRepository();

    const invalidTitle = await repo.create({ title: "", amount: 10000 });
    expect(invalidTitle.ok).toBe(false);
    expect(invalidTitle.code).toBe("VALIDATION_ERROR");

    const invalidAmount = await repo.create({ title: "Test", amount: -5000 });
    expect(invalidAmount.ok).toBe(false);
    expect(invalidAmount.code).toBe("VALIDATION_ERROR");

    const notFoundUpdate = await repo.update(999999, { title: "Test", amount: 10000 });
    expect(notFoundUpdate.ok).toBe(false);
    expect(notFoundUpdate.code).toBe("NOT_FOUND");

    const notFoundDelete = await repo.delete(999999);
    expect(notFoundDelete.ok).toBe(false);
    expect(notFoundDelete.code).toBe("NOT_FOUND");
  });

  it("menghitung agregasi statistik getStats dengan akurat pada tanggal tengah bulan", async () => {
    vi.useFakeTimers();
    // Jumat, 15 Jan 2027 14:00 WIB (awal minggu: Senin 11 Jan 2027 00:00 WIB, awal bulan: 1 Jan 2027 00:00 WIB)
    vi.setSystemTime(new Date("2027-01-15T14:00:00+07:00"));

    mockStorage[DEMO_STORAGE_KEY] = JSON.stringify([
      {
        id: 1,
        title: "Kopi Pagi",
        amount: 20000,
        created_at: "2027-01-15T08:00:00+07:00",
        user_id: "demo-user",
      },
      {
        id: 2,
        title: "Makan Siang",
        amount: 30000,
        created_at: "2027-01-12T10:00:00+07:00",
        user_id: "demo-user",
      },
      {
        id: 3,
        title: "Belanja Awal Bulan",
        amount: 40000,
        created_at: "2027-01-05T10:00:00+07:00",
        user_id: "demo-user",
      },
      {
        id: 4,
        title: "Transaksi Bulan Lalu",
        amount: 50000,
        created_at: "2026-12-20T10:00:00+07:00",
        user_id: "demo-user",
      },
    ]);

    const repo = new LocalExpenseRepository();
    const statsRes = await repo.getStats();

    expect(statsRes.ok).toBe(true);
    expect(statsRes.data).toEqual({
      today_total: 20000,
      week_total: 50000,
      month_total: 90000,
      grand_total: 140000,
    });
  });

  it("menghitung agregasi statistik getStats dengan akurat pada batas awal bulan dan tahun (week_total > month_total)", async () => {
    vi.useFakeTimers();
    // Sabtu, 2 Jan 2027 01:15 WIB (awal minggu: Senin 28 Des 2026 00:00 WIB < awal bulan: 1 Jan 2027 00:00 WIB)
    vi.setSystemTime(new Date("2027-01-02T01:15:00+07:00"));

    mockStorage[DEMO_STORAGE_KEY] = JSON.stringify([
      {
        id: 1,
        title: "Kopi Susu Gula Aren (Demo)",
        amount: 22000,
        created_at: "2027-01-02T00:45:00+07:00",
        user_id: "demo-user",
      },
      {
        id: 2,
        title: "Makan Siang Soto Ayam (Demo)",
        amount: 35000,
        created_at: "2027-01-01T22:00:00+07:00",
        user_id: "demo-user",
      },
      {
        id: 3,
        title: "Bensin Motor Pertalite (Demo)",
        amount: 50000,
        created_at: "2026-12-31T15:00:00+07:00",
        user_id: "demo-user",
      },
      {
        id: 4,
        title: "Buku Tulis Catatan (Demo)",
        amount: 18000,
        created_at: "2026-12-23T12:00:00+07:00",
        user_id: "demo-user",
      },
    ]);

    const repo = new LocalExpenseRepository();
    const statsRes = await repo.getStats();

    expect(statsRes.ok).toBe(true);
    expect(statsRes.data).toEqual({
      today_total: 22000,
      week_total: 107000,
      month_total: 57000,
      grand_total: 125000,
    });
  });
});
