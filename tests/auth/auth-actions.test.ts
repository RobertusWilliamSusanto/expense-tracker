import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock dependencies
const mockRevalidatePath = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

// State fake Supabase
let currentUser: { id: string; email: string } | null = null;
let getUserError: { message: string; status?: number } | null = null;
let signInError: { message: string; status?: number; code?: string } | null = null;
let signOutError: { message: string } | null = null;
const signOutSpy = vi.fn();
const insertSpy = vi.fn();
const updateSpy = vi.fn();
const deleteSpy = vi.fn();

const fakeSupabase = {
  auth: {
    getUser: vi.fn(async () => ({
      data: { user: currentUser },
      error: getUserError,
    })),
    signInWithPassword: vi.fn(async () => ({
      data: currentUser ? { user: currentUser, session: {} } : { user: null, session: null },
      error: signInError,
    })),
    signOut: vi.fn(async (options?: { scope?: string }) => {
      signOutSpy(options);
      return { error: signOutError };
    }),
  },
  from: vi.fn((table: string) => ({
    insert: vi.fn(async (payload: unknown[]) => {
      insertSpy(table, payload);
      return { error: null };
    }),
    update: vi.fn((payload: unknown) => ({
      eq: vi.fn(async (column: string, val: unknown) => {
        updateSpy(table, payload, column, val);
        return { error: null };
      }),
    })),
    delete: vi.fn(() => ({
      eq: vi.fn(async (column: string, val: unknown) => {
        deleteSpy(table, column, val);
        return { error: null };
      }),
    })),
  })),
  rpc: vi.fn(async () => ({
    data: [{ today_total: 10000, week_total: 20000, month_total: 50000, grand_total: 50000 }],
    error: null,
  })),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => fakeSupabase),
}));

// Import actions under test after mocks are registered
import {
  loginAction,
  logoutAction,
  createExpense,
  updateExpense,
  deleteExpense,
  fetchExpenseStats,
} from "@/app/actions";

describe("L3a: Auth Server Actions & Identity Guard", () => {
  const originalAppEnv = process.env.NEXT_PUBLIC_APP_ENV;
  const originalVercelEnv = process.env.VERCEL_ENV;

  beforeEach(() => {
    vi.clearAllMocks();
    currentUser = null;
    getUserError = null;
    signInError = null;
    signOutError = null;
    // Set sandbox agar lolos Lapis 1 (env-guard) untuk menguji Lapis 2 (getUser guard)
    process.env.NEXT_PUBLIC_APP_ENV = "sandbox";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_APP_ENV = originalAppEnv;
    process.env.VERCEL_ENV = originalVercelEnv;
  });

  describe("1. Guard Identitas Pemilik pada Mutasi", () => {
    it("menolak createExpense jika getUser mengembalikan null (unauthorized)", async () => {
      currentUser = null;
      const res = await createExpense({ title: "Beli Kopi", amount: 25000 });
      expect(res.ok).toBe(false);
      expect(res.code).toBe("UNAUTHORIZED");
      expect(res.message).toMatch(/sesi pemilik tidak valid/i);
      expect(insertSpy).not.toHaveBeenCalled();
    });

    it("menolak updateExpense jika getUser mengembalikan null (unauthorized)", async () => {
      currentUser = null;
      const res = await updateExpense(1, { title: "Beli Makan", amount: 35000 });
      expect(res.ok).toBe(false);
      expect(res.code).toBe("UNAUTHORIZED");
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it("menolak deleteExpense jika getUser mengembalikan null (unauthorized)", async () => {
      currentUser = null;
      const res = await deleteExpense(1);
      expect(res.ok).toBe(false);
      expect(res.code).toBe("UNAUTHORIZED");
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it("mengizinkan mutasi saat ada user autentikasi dan mengisi user_id", async () => {
      currentUser = { id: "user-owner-123", email: "owner@betpay.test" };
      const res = await createExpense({ title: "Beli Buku", amount: 120000 });
      expect(res.ok).toBe(true);
      expect(res.success).toBe(true);
      expect(insertSpy).toHaveBeenCalledWith("expenses", [
        { title: "Beli Buku", amount: 120000, user_id: "user-owner-123" },
      ]);
      expect(mockRevalidatePath).toHaveBeenCalledWith("/");
    });

    it("mengizinkan updateExpense dan deleteExpense saat ada user autentikasi", async () => {
      currentUser = { id: "user-owner-123", email: "owner@betpay.test" };
      const updateRes = await updateExpense(10, { title: "Beli Bensin", amount: 50000 });
      expect(updateRes.ok).toBe(true);
      expect(updateSpy).toHaveBeenCalledWith("expenses", { title: "Beli Bensin", amount: 50000 }, "id", 10);

      const deleteRes = await deleteExpense(10);
      expect(deleteRes.ok).toBe(true);
      expect(deleteSpy).toHaveBeenCalledWith("expenses", "id", 10);
    });

    it("fail-safe: menolak mutasi jika terjadi error tak terduga pada getUser", async () => {
      currentUser = null;
      getUserError = { message: "Internal Auth Gateway Timeout", status: 504 };

      const res = await createExpense({ title: "Susu", amount: 20000 });
      expect(res.ok).toBe(false);
      expect(res.code).toBe("UNAUTHORIZED");
      expect(insertSpy).not.toHaveBeenCalled();
    });

    it("fetchExpenseStats mengembalikan nilai nol tanpa error jika belum login", async () => {
      currentUser = null;
      const stats = await fetchExpenseStats();
      expect(stats).toEqual({
        today_total: 0,
        week_total: 0,
        month_total: 0,
        grand_total: 0,
      });
      expect(fakeSupabase.rpc).not.toHaveBeenCalled();
    });
  });

  describe("2. Server Action Login (B1)", () => {
    it("sukses login saat kredensial valid dan memicu revalidasi", async () => {
      signInError = null;
      const res = await loginAction({ email: "owner@betpay.test", password: "SecretPassword123" });
      expect(res.ok).toBe(true);
      expect(mockRevalidatePath).toHaveBeenCalledWith("/", "layout");
    });

    it("menolak dengan pesan generik saat kredensial salah", async () => {
      signInError = { message: "Invalid login credentials", status: 400 };
      const res = await loginAction({ email: "owner@betpay.test", password: "WrongPassword" });
      expect(res.ok).toBe(false);
      expect(res.code).toBe("INVALID_CREDENTIALS");
      expect(res.message).toBe("Email atau password salah");
    });

    it("menolak dengan pesan generik saat email tidak berformat valid (zod)", async () => {
      const res = await loginAction({ email: "not-an-email", password: "SecretPassword123" });
      expect(res.ok).toBe(false);
      expect(res.code).toBe("INVALID_CREDENTIALS");
      expect(res.message).toBe("Email atau password salah");
      expect(fakeSupabase.auth.signInWithPassword).not.toHaveBeenCalled();
    });

    it("menangani rate-limit (HTTP 429) dengan pesan yang ramah", async () => {
      signInError = {
        message: "over_request_rate_limit",
        code: "over_request_rate_limit",
        status: 429,
      };
      const res = await loginAction({ email: "owner@betpay.test", password: "AnyPassword" });
      expect(res.ok).toBe(false);
      expect(res.code).toBe("RATE_LIMITED");
      expect(res.message).toBe("Terlalu banyak percobaan, coba lagi beberapa menit lagi.");
    });
  });

  describe("3. Server Action Logout", () => {
    it("memanggil signOut dengan scope 'global' dan merevalidasi layout", async () => {
      const res = await logoutAction();
      expect(res.ok).toBe(true);
      expect(signOutSpy).toHaveBeenCalledWith({ scope: "global" });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/", "layout");
    });
  });
});
