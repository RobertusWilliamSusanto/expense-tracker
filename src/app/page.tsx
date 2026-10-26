import React from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isAuthTokenCookie } from "@/lib/supabase/cookie";
import DemoTracker from "@/components/demo-tracker";
import SessionRecoveryScreen from "@/components/session-recovery-screen";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams?: Promise<{ demo?: string }>;
}

export default async function Page({ searchParams }: PageProps = {}) {
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const isExplicitDemo = resolvedSearchParams.demo === "1";

  // Periksa apakah browser mengirim cookie sesi Supabase (tunggal maupun bercabang .0/.1)
  const cookieStore = await cookies();
  const allCookies = cookieStore.getAll();
  const hasAuthCookie = allCookies.some((c) => isAuthTokenCookie(c.name));

  // Jika pengunjung meminta mode demo secara eksplisit via ?demo=1, sajikan demo
  if (isExplicitDemo) {
    return React.createElement(DemoTracker);
  }

  // Jika tidak ada cookie sesi sama sekali: pengunjung murni anonim -> sajikan demo
  if (!hasAuthCookie) {
    return React.createElement(DemoTracker);
  }

  // Jika ada cookie auth: verifikasi keabsahan sesi
  let isOwner = false;
  let isServiceUnavailable = false;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();

    if (!error && data?.user) {
      isOwner = true;
    } else if (error) {
      if (
        error.name === "AuthRetryableFetchError" ||
        error.status === 500 ||
        error.status === 502 ||
        error.status === 503 ||
        error.status === 504 ||
        error.message?.toLowerCase().includes("fetch failed")
      ) {
        isServiceUnavailable = true;
      }
    }
  } catch (err: unknown) {
    isOwner = false;
    const msg = err instanceof Error ? err.message.toLowerCase() : "";
    if (msg.includes("fetch failed") || msg.includes("enotfound") || msg.includes("network")) {
      isServiceUnavailable = true;
    }
  }

  if (isOwner) {
    const OwnerTracker = (await import("@/components/owner-tracker")).default;
    return React.createElement(OwnerTracker);
  }

  // Cookie auth ADA tetapi sesi gagal diverifikasi (kedaluwarsa, revoke, atau network fail)
  return React.createElement(SessionRecoveryScreen, { isServiceUnavailable });
}
