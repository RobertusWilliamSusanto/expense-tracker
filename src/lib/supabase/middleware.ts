import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Pola resmi @supabase/ssr updateSession.
 * Sumber Dokumentasi: https://supabase.com/docs/guides/auth/server-side/nextjs
 * Rujukan Desain: node_modules/@supabase/ssr/docs/design.md (Pattern 1: Middleware)
 *
 * Middleware bertindak sebagai proxy layer untuk memperbarui token sesi jika kedaluwarsa,
 * dan meneruskan cookies yang diperbarui baik ke request downstream maupun response klien.
 */
export async function updateSession(request: NextRequest) {
  const supabaseResponse = NextResponse.next({
    request,
  });

  // Terapkan header anti-cache pada rute "/" untuk memastikan mode ganda (demo/owner) selalu dievaluasi segar (R6)
  if (request.nextUrl.pathname === "/") {
    supabaseResponse.headers.set("Cache-Control", "private, no-store, must-revalidate");
    supabaseResponse.headers.set("Vary", "Cookie");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // PENTING: Periksa keberadaan cookie sesi Supabase (prefix "sb-" dan memuat "-auth-token").
  // Jika pengunjung tidak memiliki cookie sesi sama sekali (pengunjung mode demo murni),
  // lewati panggilan getUser() sepenuhnya (short-circuit). Tanpa cookie = tidak ada penanda x-session-status.
  const allCookies = request.cookies.getAll();
  const hasAuthCookie = allCookies.some(
    (c) => c.name.startsWith("sb-") && c.name.includes("-auth-token")
  );

  if (!hasAuthCookie) {
    return supabaseResponse;
  }

  // Jika cookie sesi ada di browser, panggil getUser() untuk memverifikasi atau merefresh token.
  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    // Penanda "expired" HANYA diset jika cookie sesi ADA tetapi gagal diperbarui
    // (mis. refresh token revoked, kedaluwarsa di server, atau manipulasi JWT).
    if (error || !user) {
      supabaseResponse.headers.set("x-session-status", "expired");
    } else {
      supabaseResponse.headers.set("x-session-status", "authenticated");
    }
  } catch {
    supabaseResponse.headers.set("x-session-status", "expired");
  }

  // Middleware TIDAK memblokir "/" (mode demo harus tetap dapat diakses tanpa login).
  return supabaseResponse;
}
