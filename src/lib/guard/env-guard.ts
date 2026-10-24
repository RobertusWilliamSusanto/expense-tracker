export interface EnvGuardResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Guard untuk melindungi database Supabase dari mutasi tidak sengaja di luar lingkungan produksi atau sandbox.
 * Mutasi hanya diizinkan jika:
 * 1. Berjalan di lingkungan produksi Vercel (process.env.VERCEL_ENV === 'production'), ATAU
 * 2. Secara eksplisit ditandai sebagai lingkungan sandbox (process.env.NEXT_PUBLIC_APP_ENV === 'sandbox').
 *
 * Pada development lokal dan preview Vercel tanpa bendera sandbox, mutasi langsung ditolak.
 */
export function assertSupabaseMutationAllowed(): EnvGuardResult {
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
