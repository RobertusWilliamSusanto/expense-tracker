import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { assertSupabaseMutationAllowed } from "@/lib/guard/env-guard";

describe("assertSupabaseMutationAllowed", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("mengizinkan mutasi pada lingkungan produksi Vercel (VERCEL_ENV === 'production')", () => {
    process.env.VERCEL_ENV = "production";
    delete process.env.NEXT_PUBLIC_APP_ENV;

    const result = assertSupabaseMutationAllowed();
    expect(result.allowed).toBe(true);
    expect(result.reason).toBeUndefined();
  });

  it("menolak mutasi pada lingkungan development dan preview jika tanpa bendera sandbox", () => {
    // Kasus 1: Development lokal murni (tanpa variabel khusus)
    delete process.env.VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_APP_ENV;

    const resDev = assertSupabaseMutationAllowed();
    expect(resDev.allowed).toBe(false);
    expect(resDev.reason).toContain("Mutasi database Supabase diblokir");

    // Kasus 2: Preview Vercel tanpa sandbox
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
