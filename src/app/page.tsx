import { createClient } from "@/lib/supabase/server";
import { Expense } from "@/types/expense";
import Header from "@/components/header";
import SummaryCard from "@/components/summary-card";
import ExpenseForm from "@/components/expense-form";
import ExpenseList from "@/components/expense-list";
import BottomTotal from "@/components/bottom-total";

export const revalidate = 0;

export default async function Home() {
  const supabase = await createClient();

  const { data: expensesData, error } = await supabase
    .from("expenses")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal mengambil data pengeluaran:", error.message);
  }

  const expenses: Expense[] = expensesData || [];
  const totalAmount = expenses.reduce((acc, curr) => acc + curr.amount, 0);

  return (
    <div className="flex flex-col justify-between min-h-screen">
      {/* Top Fixed Header */}
      <Header />

      {/* Main Content Area */}
      <main className="px-5 py-4 space-y-6 flex-1">
        {/* Summary Card */}
        <SummaryCard expenses={expenses} />

        {/* Input Form & Quick Chips */}
        <ExpenseForm />

        {/* Transaction History */}
        <ExpenseList expenses={expenses} />
      </main>

      {/* Sticky Bottom Total Footer */}
      <BottomTotal totalAmount={totalAmount} />
    </div>
  );
}