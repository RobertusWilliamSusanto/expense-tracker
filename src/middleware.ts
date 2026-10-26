import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Middleware Next.js untuk aplikasi BetPay.
 * Menerapkan pola resmi @supabase/ssr updateSession untuk sinkronisasi token sesi.
 *
 * Middleware TIDAK memblokir rute "/" maupun rute lainnya, sehingga pengunjung
 * tanpa login dapat menikmati mode demo lokal secara penuh.
 */
export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match semua request paths KECUALI:
     * - _next/static (file statis kompilasi)
     * - _next/image (file optimasi gambar)
     * - favicon.ico, robots.txt
     * - Ekstensi gambar statis: svg, png, jpg, jpeg, gif, webp
     */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
