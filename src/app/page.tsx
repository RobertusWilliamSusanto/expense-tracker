"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { Expense, ExpenseStats } from "@/types/expense";
import { fetchExpenseStats } from "@/app/actions";
import Header from "@/components/header";
import SummaryCard from "@/components/summary-card";
import ExpenseForm from "@/components/expense-form";
import ExpenseItem from "@/components/expense-item";
import EditExpenseModal from "@/components/edit-expense-modal";
import DeleteExpenseModal from "@/components/delete-expense-modal";
import BottomTotal from "@/components/bottom-total";
import { Wallet, Loader2 } from "lucide-react";

export default function Home() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [stats, setStats] = useState<ExpenseStats>({
    today_total: 0,
    week_total: 0,
    month_total: 0,
    grand_total: 0,
  });
  const [loading, setLoading] = useState(true);

  // Modal States
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Memoize Singleton Supabase Client agar tidak dibuat ulang tiap render
  const supabase = useMemo(() => createClient(), []);

  // Parallel Fetching + Race Condition Guard
  const loadData = useCallback(async () => {
    let isCurrent = true;

    try {
      // Eksekusi Parallel Fetching untuk memangkas Network Latency
      const [historyResponse, statsData] = await Promise.all([
        supabase
          .from("expenses")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        fetchExpenseStats(),
      ]);

      if (!isCurrent) return;

      if (historyResponse.data) {
        setExpenses(historyResponse.data);
      }
      setStats(statsData);
    } catch (err) {
      console.error("Failed to sync application data:", err);
    } finally {
      if (isCurrent) {
        setLoading(false);
      }
    }

    return () => {
      isCurrent = false;
    };
  }, [supabase]);

  // Realtime Subscription Management
  useEffect(() => {
    let cleanupLoadData: (() => void) | undefined;

    const runLoad = async () => {
      cleanupLoadData = await loadData();
    };

    runLoad();

    const channel = supabase
      .channel("realtime_expenses")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses" },
        () => {
          loadData();
        }
      )
      .subscribe();

    return () => {
      if (cleanupLoadData) cleanupLoadData();
      supabase.removeChannel(channel);
    };
  }, [supabase, loadData]);

  const handleEditClick = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsEditOpen(true);
  };

  const handleDeleteClick = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsDeleteOpen(true);
  };

  return (
    <div className="flex flex-col justify-between min-h-screen bg-[#0B0F17] text-white">
      <Header />

      <main className="px-5 py-4 space-y-6 flex-1 max-w-[480px] mx-auto w-full">
        {/* Summary Card berbasis RPC Aggregation WIB */}
        <SummaryCard stats={stats} />

        {/* Form Input Expense */}
        <ExpenseForm onSuccess={loadData} />

        {/* Transaction History Section */}
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Riwayat Transaksi
          </h3>

          {loading ? (
            <div className="flex items-center justify-center p-8 text-gray-500">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : expenses.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gray-800 bg-gray-900/40 p-8 text-center flex flex-col items-center justify-center">
              <div className="w-14 h-14 rounded-2xl bg-gray-800 flex items-center justify-center text-gray-400 mb-3">
                <Wallet className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-white">Belum ada pengeluaran</h4>
              <p className="text-xs text-gray-400 mt-1 max-w-[240px]">
                Catat pengeluaran pertama Anda menggunakan form di atas.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {expenses.map((expense) => (
                <ExpenseItem
                  key={expense.id}
                  expense={expense}
                  onEdit={handleEditClick}
                  onDelete={handleDeleteClick}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Realtime Bottom Total */}
      <BottomTotal grandTotal={stats.grand_total} />

      {/* Premium Edit & Delete Modals */}
      <EditExpenseModal
        expense={selectedExpense}
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSuccess={loadData}
      />

      <DeleteExpenseModal
        expense={selectedExpense}
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onSuccess={loadData}
      />
    </div>
  );
}