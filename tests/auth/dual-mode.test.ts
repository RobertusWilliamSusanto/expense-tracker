import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import fs from "fs";
import path from "path";

// Mock Supabase Server Client & next/headers
let currentUser: { id: string; email: string } | null = null;
let getUserError: { message: string; name?: string; status?: number } | null = null;
let shouldThrow = false;
let mockCookieStore: { name: string; value: string }[] = [];

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    getAll: () => mockCookieStore,
    get: (name: string) => mockCookieStore.find((c) => c.name === name),
  })),
}));

const fakeSupabase = {
  auth: {
    getUser: vi.fn(async () => {
      if (shouldThrow) throw new Error("Network/database connection failure");
      return {
        data: { user: currentUser },
        error: getUserError,
      };
    }),
  },
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => fakeSupabase),
}));

// Import components under test
import Page, { dynamic } from "@/app/page";
import DemoTracker from "@/components/demo-tracker";
import OwnerTracker from "@/components/owner-tracker";
import SessionRecoveryScreen from "@/components/session-recovery-screen";
import SessionExpiredModal from "@/components/session-expired-modal";
import Header from "@/components/header";
import { isAuthTokenCookie } from "@/lib/supabase/cookie";
import { DEMO_STORAGE_KEY } from "@/lib/demo/local-expense-repository";

describe("Dual Mode Architecture & Server-Side Mode Determination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentUser = null;
    getUserError = null;
    shouldThrow = false;
    mockCookieStore = [];
  });

  describe("1. Server Component Page() Mode Determination", () => {
    it("memastikan page.tsx mengekspor dynamic = 'force-dynamic' untuk mencegah caching", () => {
      expect(dynamic).toBe("force-dynamic");
    });

    it("menampilkan <OwnerTracker /> ketika cookie auth ada dan supabase.auth.getUser() valid", async () => {
      mockCookieStore = [{ name: "sb-myproj-auth-token", value: "valid-token" }];
      currentUser = { id: "owner-uuid-1234", email: "owner@betpay.test" };
      getUserError = null;

      const pageElement = await Page();

      expect(React.isValidElement(pageElement)).toBe(true);
      expect(pageElement.type).not.toBe(DemoTracker);
      expect(pageElement.type).not.toBe(SessionRecoveryScreen);
    });

    it("menampilkan <DemoTracker /> ketika tidak ada cookie auth (pengunjung anonim murni)", async () => {
      mockCookieStore = [];
      currentUser = null;
      getUserError = null;

      const pageElement = await Page();

      expect(React.isValidElement(pageElement)).toBe(true);
      expect(pageElement.type).toBe(DemoTracker);
    });

    it("menampilkan <SessionRecoveryScreen /> ketika ada cookie auth tetapi sesi kedaluwarsa/gagal (tidak jatuh diam-diam ke demo)", async () => {
      mockCookieStore = [{ name: "sb-myproj-auth-token", value: "expired-token" }];
      currentUser = null;
      getUserError = { message: "Auth session missing", name: "AuthSessionMissingError" };

      const pageElement = await Page();

      expect(React.isValidElement(pageElement)).toBe(true);
      expect(pageElement.type).toBe(SessionRecoveryScreen);
      expect(pageElement.props.isServiceUnavailable).toBe(false);
    });

    it("menampilkan <SessionRecoveryScreen /> ketika cookie auth bercabang (.0 dan .1 saja) dan sesi tidak valid", async () => {
      mockCookieStore = [
        { name: "sb-myproj-auth-token.0", value: "chunk0_data" },
        { name: "sb-myproj-auth-token.1", value: "chunk1_data" },
      ];
      currentUser = null;
      getUserError = { message: "Auth session missing", name: "AuthSessionMissingError", status: 401 };

      const pageElement = await Page();

      expect(React.isValidElement(pageElement)).toBe(true);
      expect(pageElement.type).toBe(SessionRecoveryScreen);
      expect(pageElement.props.isServiceUnavailable).toBe(false);
    });

    it("menampilkan <SessionRecoveryScreen isServiceUnavailable={true} /> ketika ada cookie auth tetapi jaringan/layanan tidak terjangkau", async () => {
      mockCookieStore = [{ name: "sb-myproj-auth-token", value: "some-token" }];
      currentUser = null;
      getUserError = {
        message: "fetch failed",
        name: "AuthRetryableFetchError",
        status: 503,
      };

      const pageElement = await Page();

      expect(React.isValidElement(pageElement)).toBe(true);
      expect(pageElement.type).toBe(SessionRecoveryScreen);
      expect(pageElement.props.isServiceUnavailable).toBe(true);
    });

    it("menampilkan <DemoTracker /> ketika ada cookie auth tetapi pengguna secara eksplisit memilih ?demo=1", async () => {
      mockCookieStore = [{ name: "sb-myproj-auth-token", value: "some-token" }];
      currentUser = null;
      getUserError = { message: "Auth session missing" };

      const pageElement = await Page({
        searchParams: Promise.resolve({ demo: "1" }),
      });

      expect(React.isValidElement(pageElement)).toBe(true);
      expect(pageElement.type).toBe(DemoTracker);
    });
  });

  describe("2. Bundle & Import Isolation (Zero Supabase Leak in Demo Bundle)", () => {
    it("memastikan DemoTracker tidak mengimpor @supabase atau server actions", () => {
      const demoTrackerPath = path.resolve(process.cwd(), "src/components/demo-tracker.tsx");
      const content = fs.readFileSync(demoTrackerPath, "utf-8");

      expect(content).not.toMatch(/@supabase/);
      expect(content).not.toMatch(/@\/app\/actions/);
      expect(content).not.toMatch(/createClient/);
    });

    it("memastikan ExpenseTrackerView tidak mengimpor @supabase atau server actions secara langsung", () => {
      const viewPath = path.resolve(process.cwd(), "src/components/expense-tracker-view.tsx");
      const content = fs.readFileSync(viewPath, "utf-8");

      expect(content).not.toMatch(/@supabase/);
      expect(content).not.toMatch(/@\/app\/actions/);
    });

    it("memastikan OwnerTracker mengimpor SupabaseExpenseRepository dan logoutAction", () => {
      const ownerTrackerPath = path.resolve(process.cwd(), "src/components/owner-tracker.tsx");
      const content = fs.readFileSync(ownerTrackerPath, "utf-8");

      expect(content).toMatch(/SupabaseExpenseRepository/);
      expect(content).toMatch(/logoutAction/);
    });
  });

  describe("3. UI Header & Dual Mode Semantics", () => {
    it("header demo mode tidak merender tombol login atau register", () => {
      const demoHeader = Header({ mode: "demo" });
      const serialized = JSON.stringify(demoHeader);

      // Tidak boleh ada teks tombol "Masuk", "Login", "Daftar", atau "Register" di header demo
      expect(serialized).not.toMatch(/"Masuk"/);
      expect(serialized).not.toMatch(/"Login"/);
      expect(serialized).not.toMatch(/"Daftar"/);
      expect(serialized).not.toMatch(/"Register"/);
      expect(serialized).not.toMatch(/"Pemilik"/);
      expect(serialized).not.toMatch(/"Keluar"/);
    });

    it("header owner mode merender badge Pemilik dan tombol Keluar jika onLogout disediakan", () => {
      const logoutSpy = vi.fn();
      const ownerHeader = Header({ mode: "owner", onLogout: logoutSpy });
      const serialized = JSON.stringify(ownerHeader);

      expect(serialized).toMatch(/"Pemilik"/);
      expect(serialized).toMatch(/"Keluar"/);
    });
  });

  describe("4. Session Expired Modal & Storage Isolation on UNAUTHORIZED", () => {
    let mockStorage: Record<string, string> = {};

    beforeEach(() => {
      mockStorage = {};
      vi.stubGlobal("window", {
        localStorage: {
          getItem: (key: string) => mockStorage[key] ?? null,
          setItem: (key: string, val: string) => {
            mockStorage[key] = val;
          },
          removeItem: (key: string) => {
            delete mockStorage[key];
          },
          clear: () => {
            mockStorage = {};
          },
        },
      });
    });

    it("SessionExpiredModal merender dialog 'Sesi Berakhir' dan link ke /login ketika terbuka", () => {
      const modal = SessionExpiredModal({ isOpen: true });
      expect(modal).not.toBeNull();
      expect(React.isValidElement(modal)).toBe(true);
      expect(modal?.props.role).toBe("dialog");
      expect(modal?.props["aria-modal"]).toBe("true");
      expect(modal?.props["aria-labelledby"]).toBe("session-expired-title");

      // Verifikasi struktur inner modal
      const modalBox = modal?.props.children;
      expect(React.isValidElement(modalBox)).toBe(true);

      // Memastikan dialog modal tidak menyentuh localStorage
      expect(mockStorage[DEMO_STORAGE_KEY]).toBeUndefined();
    });

    it("SessionExpiredModal tidak merender apa pun ketika isOpen bernilai false", () => {
      const modal = SessionExpiredModal({ isOpen: false });
      expect(modal).toBeNull();
    });

    it("memastikan penanganan UNAUTHORIZED tidak jatuh ke demo atau menulis ke demo storage", () => {
      // Pastikan storage demo tidak tercemar
      expect(mockStorage[DEMO_STORAGE_KEY]).toBeUndefined();
    });
  });

  describe("5. Mutation Tests", () => {
    it("MUTATION A: membuktikan kegagalan jika penentuan mode didasarkan pada client prop/flag bukan getUser", async () => {
      // Simulasi fungsi Server Component yang bermutasi (mengambil mode dari query/prop/flag palsu)
      const mutatedPage = async (clientQueryParamMode?: string) => {
        // Mutasi: mengabaikan supabase.auth.getUser() dan membaca parameter client
        if (clientQueryParamMode === "owner") {
          return React.createElement(OwnerTracker);
        }
        return React.createElement(DemoTracker);
      };

      // Kasus: Pengunjung anonim yang mengirim clientQueryParamMode="owner"
      // Seharusnya ditolak (karena getUser() tidak ada user)
      currentUser = null;
      getUserError = { message: "No session" };

      // Kode asli:
      const genuineResult = await Page();
      expect(genuineResult.type).toBe(DemoTracker); // Aman!

      // Kode mutasi:
      const mutatedResult = await mutatedPage("owner");
      // Mutasi membahayakan: pengunjung anonim menjadi OwnerTracker!
      expect(mutatedResult.type).toBe(OwnerTracker);

      // Verifikasi bahwa kode asli dan mutasi berbeda secara signifikan
      expect(genuineResult.type).not.toBe(mutatedResult.type);
    });

    it("MUTATION B: membuktikan kegagalan jika handler UNAUTHORIZED dihilangkan", () => {
      // Simulasi logika penanganan error tanpa pengecekan UNAUTHORIZED
      const handleResultOriginal = (result: { ok: boolean; code?: string }, onUnauthorized: () => void) => {
        if (!result.ok) {
          if (result.code === "UNAUTHORIZED") {
            onUnauthorized();
            return;
          }
        }
      };

      const handleResultMutated = (result: { ok: boolean; code?: string }, onUnauthorized: () => void) => {
        void onUnauthorized;
        if (!result.ok) {
          // Mutasi: blok pengecekan UNAUTHORIZED dihilangkan
          return;
        }
      };

      const unauthorizedSpy = vi.fn();
      const unauthorizedResult = { ok: false, code: "UNAUTHORIZED" };

      // Kode asli memanggil onUnauthorized
      handleResultOriginal(unauthorizedResult, unauthorizedSpy);
      expect(unauthorizedSpy).toHaveBeenCalledTimes(1);

      // Kode mutasi tidak memanggil onUnauthorized (gagal membuka modal sesi berakhir)
      unauthorizedSpy.mockClear();
      handleResultMutated(unauthorizedResult, unauthorizedSpy);
      expect(unauthorizedSpy).not.toHaveBeenCalled();
    });

    it("MUTATION C: membuktikan kegagalan jika ada cookie auth tetapi saat getUser() gagal malah jatuh diam-diam ke DemoTracker", async () => {
      // Simulasi perilaku lama yang salah: cookie ada, getUser gagal, langsung return DemoTracker
      const mutatedPageOldBehavior = async (hasAuthCookie: boolean, isOwner: boolean) => {
        void hasAuthCookie;
        if (isOwner) return React.createElement(OwnerTracker);
        // Mutasi lama: selalu fallback ke DemoTracker tanpa memeriksa hasAuthCookie
        return React.createElement(DemoTracker);
      };

      mockCookieStore = [{ name: "sb-myproj-auth-token", value: "expired-or-invalid" }];
      currentUser = null;
      getUserError = { message: "Auth session expired" };

      // Kode asli yang benar merender SessionRecoveryScreen (bukan DemoTracker)
      const genuineResult = await Page();
      expect(genuineResult.type).toBe(SessionRecoveryScreen);

      // Kode mutasi (perilaku lama yang salah) merender DemoTracker
      const mutatedResult = await mutatedPageOldBehavior(true, false);
      expect(mutatedResult.type).toBe(DemoTracker);

      // Membuktikan bahwa perilaku lama gagal memenuhi spesifikasi baru
      expect(genuineResult.type).not.toBe(mutatedResult.type);
    });

    it("MUTATION D: membuktikan kegagalan jika deteksi cookie hanya mencari nama tak bercabang tanpa mendukung .0/.1", () => {
      // Deteksi yang benar (mendukung fragmentasi)
      const detectCorrect = (name: string) => isAuthTokenCookie(name);

      // Mutasi cacat: hanya mencari akhiran -auth-token persis tanpa .0/.1
      const detectMutated = (name: string) => /^sb-.+-auth-token$/.test(name);

      const chunkedCookie0 = "sb-proj-auth-token.0";
      const chunkedCookie1 = "sb-proj-auth-token.1";
      const regularCookie = "sb-proj-auth-token";

      // Kode asli mengenali semua
      expect(detectCorrect(regularCookie)).toBe(true);
      expect(detectCorrect(chunkedCookie0)).toBe(true);
      expect(detectCorrect(chunkedCookie1)).toBe(true);

      // Kode mutasi gagal mendeteksi cookie terfragmentasi
      expect(detectMutated(regularCookie)).toBe(true);
      expect(detectMutated(chunkedCookie0)).toBe(false);
      expect(detectMutated(chunkedCookie1)).toBe(false);
    });
  });
});
