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

  // PENTING: getUser() memicu refresh token jika token akses telah kedaluwarsa.
  // Dilarang menyisipkan logika mutasi antara createServerClient dan getUser().
  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    // Aturan keras L3a: Jika token gagal diperbarui (mis. refresh token hangus/expired),
    // JANGAN diam-diam jatuh ke mode demo. Tandai status sesi lewat response header
    // agar pada L4 antarmuka dapat memunculkan UX prompt sesi berakhir.
    if (error) {
      supabaseResponse.headers.set("x-session-status", "expired");
    } else if (user) {
      supabaseResponse.headers.set("x-session-status", "authenticated");
    } else {
      supabaseResponse.headers.set("x-session-status", "unauthenticated");
    }
  } catch {
    supabaseResponse.headers.set("x-session-status", "error");
  }

  // Middleware TIDAK memblokir "/" (mode demo harus tetap dapat diakses tanpa login).
  return supabaseResponse;
}
