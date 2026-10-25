import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { assertSupabaseMutationAllowed } from "@/lib/guard/env-guard";

describe("assertSupabaseMutationAllowed", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
  });

  describe("Sisi Klien (Browser)", () => {
    it("tidak memblokir mode owner produksi di browser meskipun VERCEL_ENV tidak terdefinisi (regresi klien)", () => {
      // Simulasikan lingkungan browser di mana window terdefinisi, namun VERCEL_ENV tidak ada di bundle
      vi.stubGlobal("window", {});
      delete process.env.VERCEL_ENV;
      delete process.env.NEXT_PUBLIC_APP_ENV;

      const result = assertSupabaseMutationAllowed();
      expect(result.allowed).toBe(true);
      expect(result.reason).toBeUndefined();
    });
  });

  describe("Sisi Server (Otoritatif & Fail-safe)", () => {
    it("fail-safe: menolak mutasi jika variabel lingkungan tidak terdefinisi di server", () => {
      // Pastikan di server (window undefined)
      delete process.env.VERCEL_ENV;
      delete process.env.NEXT_PUBLIC_APP_ENV;

      const result = assertSupabaseMutationAllowed();
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("Mutasi database Supabase diblokir");
    });

    it("mengizinkan mutasi pada lingkungan produksi Vercel (VERCEL_ENV === 'production')", () => {
      process.env.VERCEL_ENV = "production";
      delete process.env.NEXT_PUBLIC_APP_ENV;

      const result = assertSupabaseMutationAllowed();
      expect(result.allowed).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it("menolak mutasi pada lingkungan preview Vercel jika tanpa bendera sandbox", () => {
      process.env.VERCEL_ENV = "preview";
      delete process.env.NEXT_PUBLIC_APP_ENV;

      const resPreview = assertSupabaseMutationAllowed();
      expect(resPreview.allowed).toBe(false);
      expect(resPreview.reason).toContain("Mutasi database Supabase diblokir");
    });

    it("mengizinkan mutasi pada lingkungan development atau preview jika NEXT_PUBLIC_APP_ENV === 'sandbox'", () => {
      delete process.env.VERCEL_ENV;
      process.env.NEXT_PUBLIC_APP_ENV = "sandbox";

      const resSandboxDev = assertSupabaseMutationAllowed();
      expect(resSandboxDev.allowed).toBe(true);
      expect(resSandboxDev.reason).toBeUndefined();

      process.env.VERCEL_ENV = "preview";
      process.env.NEXT_PUBLIC_APP_ENV = "sandbox";

      const resSandboxPreview = assertSupabaseMutationAllowed();
      expect(resSandboxPreview.allowed).toBe(true);
    });
  });
});
