export interface EnvGuardResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Guard untuk melindungi database Supabase dari mutasi tidak sengaja di luar lingkungan produksi atau sandbox.
 *
 * Arsitektur Penegakan Multi-Lapis:
 * 1. Di Sisi Klien (Browser, typeof window !== "undefined"):
 *    Variabel VERCEL_ENV tidak di-inline ke bundle browser oleh Next.js karena bukan variabel NEXT_PUBLIC_*.
 *    Oleh karena itu, pelapis sisi klien mengizinkan delegasi agar mode owner di produksi tidak terblokir keliru.
 * 2. Di Sisi Server (Server Action, typeof window === "undefined"):
 *    Penegakan bersifat OTORITATIF dan FAIL-SAFE. Mutasi hanya diizinkan jika:
 *    - process.env.VERCEL_ENV === 'production', ATAU
 *    - process.env.NEXT_PUBLIC_APP_ENV === 'sandbox'.
 *    Jika lingkungan tidak terdefinisi (misal: development lokal atau preview Vercel tanpa sandbox),
 *    mutasi DITOLAK secara tegas sebelum query Supabase dieksekusi.
 */
export function assertSupabaseMutationAllowed(): EnvGuardResult {
  // Pelapis sisi klien (browser)
  if (typeof window !== "undefined") {
    return { allowed: true };
  }

  // Penegakan otoritatif sisi server
  const isVercelProd = process.env.VERCEL_ENV === "production";
  const isSandbox = process.env.NEXT_PUBLIC_APP_ENV === "sandbox";

  if (isVercelProd || isSandbox) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason:
      "Mutasi database Supabase diblokir pada lingkungan non-produksi. Tetapkan NEXT_PUBLIC_APP_ENV=sandbox pada file lingkungan untuk mengizinkan mutasi di lingkungan pengujian.",
  };
}
