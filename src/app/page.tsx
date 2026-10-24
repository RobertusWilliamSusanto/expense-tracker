"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { Expense, ExpenseStats } from "@/types/expense";
import { ExpenseRepository } from "@/lib/repository/types";
import { SupabaseExpenseRepository } from "@/lib/repository/supabase-expense-repository";
import Header from "@/components/header";
import SummaryCard from "@/components/summary-card";
import ExpenseForm from "@/components/expense-form";
import ExpenseItem from "@/components/expense-item";
import EditExpenseModal from "@/components/edit-expense-modal";
import DeleteExpenseModal from "@/components/delete-expense-modal";
import BottomTotal from "@/components/bottom-total";
import { Wallet, Loader2 } from "lucide-react";

interface HomeProps {
  repository?: ExpenseRepository;
}

export default function Home({ repository: customRepository }: HomeProps = {}) {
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

  // Repository abstraction: disuntikkan lewat prop atau fallback ke Supabase default
  const repository = useMemo(
    () => customRepository ?? new SupabaseExpenseRepository(),
    [customRepository]
  );

  // Singleton Supabase Client HANYA dibuat bila tidak ada customRepository (mode owner)
  const supabase = useMemo(
    () => (!customRepository ? createClient() : null),
    [customRepository]
  );

  // Fetching berbasis repository abstraksi
  const loadData = useCallback(async () => {
    let isCurrent = true;

    try {
      const [historyResponse, statsResponse] = await Promise.all([
        repository.list({ limit: 100 }),
        repository.getStats(),
      ]);

      if (!isCurrent) return;

      if (historyResponse.ok && historyResponse.data) {
        setExpenses(historyResponse.data);
      }
      if (statsResponse.ok && statsResponse.data) {
        setStats(statsResponse.data);
      }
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
  }, [repository]);

  // Realtime Subscription Management (hanya aktif pada mode owner default)
  useEffect(() => {
    let cleanupLoadData: (() => void) | undefined;

    const runLoad = async () => {
      cleanupLoadData = await loadData();
    };

    runLoad();

    if (!customRepository && supabase) {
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
    }

    return () => {
      if (cleanupLoadData) cleanupLoadData();
    };
  }, [supabase, loadData, customRepository]);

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
        {/* Summary Card berbasis Aggregation */}
        <SummaryCard stats={stats} />

        {/* Form Input Expense */}
        <ExpenseForm onSuccess={loadData} repository={repository} />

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

      {/* Bottom Total */}
      <BottomTotal grandTotal={stats.grand_total} />

      {/* Edit & Delete Modals */}
      <EditExpenseModal
        expense={selectedExpense}
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSuccess={loadData}
        repository={repository}
      />

      <DeleteExpenseModal
        expense={selectedExpense}
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onSuccess={loadData}
        repository={repository}
      />
    </div>
  );
}
