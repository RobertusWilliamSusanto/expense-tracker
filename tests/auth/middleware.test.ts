import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

let currentUser: { id: string } | null = null;
let getUserError: { message: string } | null = null;

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn((_url: string, _key: string, options: { cookies: { getAll: () => unknown[]; setAll: (cookies: unknown[]) => void } }) => {
    // Jalankan getAll dan setAll dummy untuk menguji integrasi callback
    options.cookies.getAll();
    options.cookies.setAll([{ name: "sb-token", value: "val", options: { path: "/" } }]);
    return {
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: currentUser },
          error: getUserError,
        })),
      },
    };
  }),
}));

import { updateSession } from "@/lib/supabase/middleware";

describe("L3a: Middleware Session Update", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentUser = null;
    getUserError = null;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "dummy-anon-key";
  });

  it("menandai x-session-status 'unauthenticated' saat tidak ada user login tanpa memblokir request", async () => {
    currentUser = null;
    getUserError = null;

    const req = new NextRequest("http://localhost:3000/");
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-session-status")).toBe("unauthenticated");
  });

  it("menandai x-session-status 'authenticated' saat ada sesi user aktif", async () => {
    currentUser = { id: "user-123" };
    getUserError = null;

    const req = new NextRequest("http://localhost:3000/");
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-session-status")).toBe("authenticated");
  });

  it("menandai x-session-status 'expired' saat getUser menghasilkan error token kedaluwarsa", async () => {
    currentUser = null;
    getUserError = { message: "JWT expired" };

    const req = new NextRequest("http://localhost:3000/");
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-session-status")).toBe("expired");
  });
});
