"use client";

import { useMemo } from "react";
import { LocalExpenseRepository } from "@/lib/demo/local-expense-repository";
import ExpenseTrackerView from "@/components/expense-tracker-view";

export default function DemoTracker() {
  const repository = useMemo(() => new LocalExpenseRepository(), []);

  return <ExpenseTrackerView mode="demo" repository={repository} />;
}
