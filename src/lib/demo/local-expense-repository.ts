import { z } from "zod";
import { Expense, ExpenseStats, expenseSchema } from "@/types/expense";
import { ExpenseRepository, RepoResult } from "@/lib/repository/types";

export const DEMO_STORAGE_KEY = "betpay_demo_expenses_v1";
export const MAX_DEMO_ITEMS = 200;

export const FICTITIOUS_TITLE_ALLOWLIST = [
  "Kopi Susu Gula Aren (Demo)",
  "Makan Siang Soto Ayam (Demo)",
  "Bensin Motor Pertalite (Demo)",
  "Buku Tulis Catatan (Demo)",
] as const;

export const FICTITIOUS_DEMO_SEED: readonly Expense[] = Object.freeze([
  {
    id: 1,
    title: FICTITIOUS_TITLE_ALLOWLIST[0],
    amount: 22000,
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    user_id: "demo-user",
  },
  {
    id: 2,
    title: FICTITIOUS_TITLE_ALLOWLIST[1],
    amount: 35000,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    user_id: "demo-user",
  },
  {
    id: 3,
    title: FICTITIOUS_TITLE_ALLOWLIST[2],
    amount: 50000,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
    user_id: "demo-user",
  },
  {
    id: 4,
    title: FICTITIOUS_TITLE_ALLOWLIST[3],
    amount: 18000,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 10).toISOString(),
    user_id: "demo-user",
  },
]);

const storedExpenseSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(100),
  amount: z.number().positive(),
  created_at: z.string().min(1),
  user_id: z.string().optional().nullable(),
});

function getWibDate(date: Date) {
  const wibTime = date.getTime() + 7 * 60 * 60 * 1000;
  const d = new Date(wibTime);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    dayOfWeek: d.getUTCDay(),
    time: wibTime,
  };
}

export class LocalExpenseRepository implements ExpenseRepository {
  private memoryStore: Expense[];

  constructor() {
    this.memoryStore = this.loadFromStorage();
  }

  private isStorageAvailable(): boolean {
    return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
  }

  private loadFromStorage(): Expense[] {
    if (!this.isStorageAvailable()) {
      return FICTITIOUS_DEMO_SEED.map((item) => ({ ...item }));
    }

    try {
      const raw = window.localStorage.getItem("betpay_demo_expenses_v1");
      if (!raw) {
        const seed = FICTITIOUS_DEMO_SEED.map((item) => ({ ...item }));
        this.safeSetStorage(seed);
        return seed;
      }

      const parsed = JSON.parse(raw);

      // Batasan jumlah array > 200 ditolak dan direset ke seed
      if (!Array.isArray(parsed) || parsed.length > MAX_DEMO_ITEMS) {
        const seed = FICTITIOUS_DEMO_SEED.map((item) => ({ ...item }));
        this.safeSetStorage(seed);
        return seed;
      }

      // Validasi skema setiap item dengan zod
      const validatedItems: Expense[] = [];
      for (const item of parsed) {
        const result = storedExpenseSchema.safeParse(item);
        if (!result.success) {
          // Data rusak / skema salah ditemukan -> reset ke seed
          const seed = FICTITIOUS_DEMO_SEED.map((s) => ({ ...s }));
          this.safeSetStorage(seed);
          return seed;
        }
        validatedItems.push(result.data as Expense);
      }

      return validatedItems;
    } catch {
      const seed = FICTITIOUS_DEMO_SEED.map((item) => ({ ...item }));
      this.safeSetStorage(seed);
      return seed;
    }
  }

  private safeSetStorage(items: Expense[]): void {
    if (this.isStorageAvailable()) {
      try {
        window.localStorage.setItem("betpay_demo_expenses_v1", JSON.stringify(items));
      } catch {
        // Kuota penuh atau storage diblokir; jangan crash, biarkan memoryStore berjalan
      }
    }
  }

  private saveToStorage(): void {
    this.safeSetStorage(this.memoryStore);
  }

  async list(options?: { limit?: number }): Promise<RepoResult<Expense[]>> {
    const sorted = [...this.memoryStore].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const limit = options?.limit ?? 100;
    return {
      ok: true,
      data: sorted.slice(0, limit),
    };
  }

  async create(data: { title: string; amount: number }): Promise<RepoResult<Expense>> {
    const validation = expenseSchema.safeParse(data);
    if (!validation.success) {
      return { ok: false, code: "VALIDATION_ERROR" };
    }

    const nextId =
      this.memoryStore.length > 0
        ? Math.max(...this.memoryStore.map((item) => item.id)) + 1
        : 1;

    const newExpense: Expense = {
      id: nextId,
      title: validation.data.title,
      amount: validation.data.amount,
      created_at: new Date().toISOString(),
      user_id: "demo-user",
    };

    this.memoryStore.unshift(newExpense);
    this.saveToStorage();

    return {
      ok: true,
      data: newExpense,
    };
  }

  async update(
    id: number,
    data: { title: string; amount: number }
  ): Promise<RepoResult<Expense>> {
    const validation = expenseSchema.safeParse(data);
    if (!validation.success) {
      return { ok: false, code: "VALIDATION_ERROR" };
    }

    const index = this.memoryStore.findIndex((item) => item.id === id);
    if (index === -1) {
      return { ok: false, code: "NOT_FOUND" };
    }

    const updated: Expense = {
      ...this.memoryStore[index],
      title: validation.data.title,
      amount: validation.data.amount,
    };

    this.memoryStore[index] = updated;
    this.saveToStorage();

    return {
      ok: true,
      data: updated,
    };
  }

  async delete(id: number): Promise<RepoResult<void>> {
    const index = this.memoryStore.findIndex((item) => item.id === id);
    if (index === -1) {
      return { ok: false, code: "NOT_FOUND" };
    }

    this.memoryStore.splice(index, 1);
    this.saveToStorage();

    return { ok: true };
  }

  async getStats(): Promise<RepoResult<ExpenseStats>> {
    const nowWib = getWibDate(new Date());

    let today_total = 0;
    let week_total = 0;
    let month_total = 0;
    let grand_total = 0;

    // Batas hari WIB: 00:00:00 WIB
    const startOfDayWib =
      Date.UTC(nowWib.year, nowWib.month, nowWib.day) - 7 * 60 * 60 * 1000;

    // Batas minggu WIB: Senin 00:00:00 WIB
    const daysSinceMonday = nowWib.dayOfWeek === 0 ? 6 : nowWib.dayOfWeek - 1;
    const startOfWeekWib = startOfDayWib - daysSinceMonday * 24 * 60 * 60 * 1000;

    // Batas bulan WIB: Tanggal 1 00:00:00 WIB
    const startOfMonthWib =
      Date.UTC(nowWib.year, nowWib.month, 1) - 7 * 60 * 60 * 1000;

    for (const item of this.memoryStore) {
      const itemTime = new Date(item.created_at).getTime();
      const amount = Number(item.amount) || 0;

      grand_total += amount;

      if (itemTime >= startOfDayWib) {
        today_total += amount;
      }
      if (itemTime >= startOfWeekWib) {
        week_total += amount;
      }
      if (itemTime >= startOfMonthWib) {
        month_total += amount;
      }
    }

    return {
      ok: true,
      data: {
        today_total,
        week_total,
        month_total,
        grand_total,
      },
    };
  }

  async resetDemo(): Promise<RepoResult<void>> {
    this.memoryStore = FICTITIOUS_DEMO_SEED.map((item) => ({ ...item }));
    if (this.isStorageAvailable()) {
      try {
        window.localStorage.removeItem("betpay_demo_expenses_v1");
        this.safeSetStorage(this.memoryStore);
      } catch {
        // Abaikan
      }
    }
    return { ok: true };
  }
}
