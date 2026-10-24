import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  LocalExpenseRepository,
  DEMO_STORAGE_KEY,
  FICTITIOUS_DEMO_SEED,
} from "@/lib/demo/local-expense-repository";

describe("LocalExpenseRepository", () => {
  let mockStorage: Record<string, string> = {};

  beforeEach(() => {
    mockStorage = {};
    const fakeLocalStorage = {
      getItem: vi.fn((key: string) => mockStorage[key] ?? null),
      setItem: vi.fn((key: string, value: string) => {
        mockStorage[key] = value;
      }),
      removeItem: vi.fn((key: string) => {
        delete mockStorage[key];
      }),
      clear: vi.fn(() => {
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
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("memastikan seed awal 100% fiktif dan tidak memuat data pribadi", async () => {
    const repo = new LocalExpenseRepository();
    const result = await repo.list();

    expect(result.ok).toBe(true);
    expect(result.data).toBeDefined();
    expect(result.data?.length).toBe(FICTITIOUS_DEMO_SEED.length);

    for (const item of result.data ?? []) {
      expect(item.title).toContain("(Demo)");
      expect(item.user_id).toBe("demo-user");
      expect(item.amount).toBeGreaterThan(0);
    }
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
    expect(createRes.data?.amount).toBe(15000);

    const createdId = createRes.data!.id;

    // Verify presence in list
    const listAfterCreate = await repo.list();
    const foundCreated = listAfterCreate.data?.find((i) => i.id === createdId);
    expect(foundCreated).toBeDefined();
    expect(foundCreated?.title).toBe("Snack Pisang Goreng (Demo)");

    // 2. Update
    const updateRes = await repo.update(createdId, {
      title: "Snack Pisang Bakar Keju (Demo)",
      amount: 20000,
    });
    expect(updateRes.ok).toBe(true);
    expect(updateRes.data?.title).toBe("Snack Pisang Bakar Keju (Demo)");
    expect(updateRes.data?.amount).toBe(20000);

    // Verify updated in list
    const listAfterUpdate = await repo.list();
    const foundUpdated = listAfterUpdate.data?.find((i) => i.id === createdId);
    expect(foundUpdated?.title).toBe("Snack Pisang Bakar Keju (Demo)");
    expect(foundUpdated?.amount).toBe(20000);

    // 3. Delete
    const deleteRes = await repo.delete(createdId);
    expect(deleteRes.ok).toBe(true);

    const listAfterDelete = await repo.list();
    const foundDeleted = listAfterDelete.data?.find((i) => i.id === createdId);
    expect(foundDeleted).toBeUndefined();
  });

  it("menolak input tidak valid dengan kode VALIDATION_ERROR dan ID fiktif dengan NOT_FOUND", async () => {
    const repo = new LocalExpenseRepository();

    // Judul kosong
    const invalidTitle = await repo.create({ title: "", amount: 10000 });
    expect(invalidTitle.ok).toBe(false);
    expect(invalidTitle.code).toBe("VALIDATION_ERROR");

    // Nominal negatif
    const invalidAmount = await repo.create({ title: "Test", amount: -5000 });
    expect(invalidAmount.ok).toBe(false);
    expect(invalidAmount.code).toBe("VALIDATION_ERROR");

    // Update ID tidak ada
    const notFoundUpdate = await repo.update(999999, { title: "Test", amount: 10000 });
    expect(notFoundUpdate.ok).toBe(false);
    expect(notFoundUpdate.code).toBe("NOT_FOUND");

    // Delete ID tidak ada
    const notFoundDelete = await repo.delete(999999);
    expect(notFoundDelete.ok).toBe(false);
    expect(notFoundDelete.code).toBe("NOT_FOUND");
  });

  it("memvalidasi persistensi ke localStorage berkunci betpay_demo_expenses_v1", async () => {
    expect(DEMO_STORAGE_KEY).toBe("betpay_demo_expenses_v1");

    const repo1 = new LocalExpenseRepository();
    await repo1.create({ title: "Item Persistensi", amount: 77000 });

    // Pastikan tersimpan di localStorage dengan kunci spesifik
    const rawStored = mockStorage[DEMO_STORAGE_KEY];
    expect(rawStored).toBeDefined();
    expect(rawStored).toContain("Item Persistensi");
    expect(rawStored).toContain("77000");

    // Inisialisasi repo2 baru, harus membaca data yang dipersistensikan
    const repo2 = new LocalExpenseRepository();
    const list2 = await repo2.list();
    const itemPersisted = list2.data?.find((i) => i.title === "Item Persistensi");
    expect(itemPersisted).toBeDefined();
    expect(itemPersisted?.amount).toBe(77000);
  });

  it("menghitung agregasi statistik getStats dengan akurat", async () => {
    const repo = new LocalExpenseRepository();
    const statsRes = await repo.getStats();

    expect(statsRes.ok).toBe(true);
    expect(statsRes.data).toBeDefined();
    expect(statsRes.data?.grand_total).toBeGreaterThan(0);
    expect(statsRes.data?.today_total).toBeGreaterThanOrEqual(0);
    expect(statsRes.data?.week_total).toBeGreaterThanOrEqual(statsRes.data!.today_total);
    expect(statsRes.data?.month_total).toBeGreaterThanOrEqual(statsRes.data!.week_total);
  });

  it("melakukan reset demo kembali ke data seed awal dan membersihkan modifikasi", async () => {
    const repo = new LocalExpenseRepository();

    // Tambah item baru
    await repo.create({ title: "Item Baru Sebelum Reset", amount: 99000 });
    const listBeforeReset = await repo.list();
    expect(listBeforeReset.data?.some((i) => i.title === "Item Baru Sebelum Reset")).toBe(true);

    // Eksekusi resetDemo
    const resetRes = await repo.resetDemo();
    expect(resetRes.ok).toBe(true);

    // Verifikasi kembali ke seed
    const listAfterReset = await repo.list();
    expect(listAfterReset.data?.length).toBe(FICTITIOUS_DEMO_SEED.length);
    expect(listAfterReset.data?.some((i) => i.title === "Item Baru Sebelum Reset")).toBe(false);

    // Verifikasi storage tersinkronisasi kembali ke seed
    const stored = JSON.parse(mockStorage[DEMO_STORAGE_KEY]);
    expect(stored.length).toBe(FICTITIOUS_DEMO_SEED.length);
  });

  it("menjamin NOL panggilan fetch dan WebSocket selama seluruh operasi demo", async () => {
    const fetchSpy = vi.fn();
    const wsSpy = vi.fn();

    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("WebSocket", wsSpy);

    const repo = new LocalExpenseRepository();

    // Jalankan seluruh siklus
    await repo.list();
    const item = await repo.create({ title: "Pemeriksaan Jaringan", amount: 10000 });
    if (item.data) {
      await repo.update(item.data.id, { title: "Pemeriksaan Jaringan Edit", amount: 12000 });
      await repo.getStats();
      await repo.delete(item.data.id);
    }
    await repo.resetDemo();

    // Pastikan tidak ada satupun request jaringan
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(wsSpy).not.toHaveBeenCalled();
  });
});
