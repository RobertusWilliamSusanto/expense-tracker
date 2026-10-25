import React from "react";
import { createClient } from "@/lib/supabase/server";
import DemoTracker from "@/components/demo-tracker";
import OwnerTracker from "@/components/owner-tracker";

export const dynamic = "force-dynamic";

export default async function Page() {
  let isOwner = false;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) {
      isOwner = true;
    }
  } catch {
    isOwner = false;
  }

  if (isOwner) {
    return React.createElement(OwnerTracker);
  }

  return React.createElement(DemoTracker);
}
