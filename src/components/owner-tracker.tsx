"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { SupabaseExpenseRepository } from "@/lib/repository/supabase-expense-repository";
import { logoutAction } from "@/app/actions";
import ExpenseTrackerView from "@/components/expense-tracker-view";

export default function OwnerTracker() {
  const router = useRouter();
  const repository = useMemo(() => new SupabaseExpenseRepository(), []);

  const handleLogout = async () => {
    await logoutAction();
    router.replace("/");
    router.refresh();
  };

  return (
    <ExpenseTrackerView
      mode="owner"
      repository={repository}
      onLogout={handleLogout}
    />
  );
}
