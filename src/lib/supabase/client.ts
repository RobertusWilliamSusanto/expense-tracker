import { createBrowserClient } from "@supabase/ssr";

// Singleton instance cache untuk mencegah re-instansiasi di client-side
let clientSingleton: ReturnType<typeof createBrowserClient> | undefined;

export function createClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Kredensial Supabase hilang! Periksa file .env.local Anda.");
  }

  if (typeof window === "undefined") {
    // Server-side rendering (SSR) fallback instance
    return createBrowserClient(supabaseUrl, supabaseAnonKey);
  }

  // Reuse existing instance di Client-side
  if (!clientSingleton) {
    clientSingleton = createBrowserClient(supabaseUrl, supabaseAnonKey);
  }

  return clientSingleton;
}