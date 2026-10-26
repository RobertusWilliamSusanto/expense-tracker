import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

let currentUser: { id: string } | null = null;
let getUserError: { message: string } | null = null;
const getUserSpy = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn((_url: string, _key: string, options: { cookies: { getAll: () => unknown[]; setAll: (cookies: unknown[]) => void } }) => {
    return {
      auth: {
        getUser: vi.fn(async () => {
          getUserSpy();
          // Simulasikan setAll dipanggil saat getUser merefresh token jika perlu
          if (currentUser) {
            options.cookies.setAll([{ name: "sb-auth-token", value: "val", options: { path: "/" } }]);
          }
          return {
            data: { user: currentUser },
            error: getUserError,
          };
        }),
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

  it("tanpa cookie sesi: melewati getUser (short-circuit) dan tidak menyetel penanda x-session-status", async () => {
    currentUser = null;
    getUserError = null;

    // Request tanpa cookie auth apa pun
    const req = new NextRequest("http://localhost:3000/");
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-session-status")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("private, no-store, must-revalidate");
    expect(getUserSpy).not.toHaveBeenCalled();
  });

  it("cookie sesi valid: memanggil getUser dan menandai x-session-status 'authenticated'", async () => {
    currentUser = { id: "user-123" };
    getUserError = null;

    const req = new NextRequest("http://localhost:3000/", {
      headers: {
        cookie: "sb-myproj-auth-token=valid-jwt-token",
      },
    });
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-session-status")).toBe("authenticated");
    expect(getUserSpy).toHaveBeenCalledTimes(1);
  });

  it("cookie sesi kedaluwarsa: ada cookie auth tetapi getUser error, menandai x-session-status 'expired'", async () => {
    currentUser = null;
    getUserError = { message: "JWT expired" };

    const req = new NextRequest("http://localhost:3000/", {
      headers: {
        cookie: "sb-myproj-auth-token=expired-jwt-token",
      },
    });
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-session-status")).toBe("expired");
    expect(getUserSpy).toHaveBeenCalledTimes(1);
  });

  it("cookie sesi terfragmentasi (chunked .0 dan .1): mendeteksi cookie dan memanggil getUser", async () => {
    currentUser = { id: "user-chunked-123" };
    getUserError = null;

    const req = new NextRequest("http://localhost:3000/", {
      headers: {
        cookie: "sb-myproj-auth-token.0=chunk0_data; sb-myproj-auth-token.1=chunk1_data",
      },
    });
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-session-status")).toBe("authenticated");
    expect(getUserSpy).toHaveBeenCalledTimes(1);
  });
});
