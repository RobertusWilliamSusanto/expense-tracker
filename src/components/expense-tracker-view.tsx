"use client";

import { useEffect, useState, useCallback } from "react";
import { Expense, ExpenseStats } from "@/types/expense";
import { ExpenseRepository } from "@/lib/repository/types";
import Header from "@/components/header";
import SummaryCard from "@/components/summary-card";
import ExpenseForm from "@/components/expense-form";
import ExpenseItem from "@/components/expense-item";
import EditExpenseModal from "@/components/edit-expense-modal";
import DeleteExpenseModal from "@/components/delete-expense-modal";
import SessionExpiredModal from "@/components/session-expired-modal";
import BottomTotal from "@/components/bottom-total";
import { Wallet, Loader2, AlertTriangle, RefreshCw } from "lucide-react";

export interface ExpenseTrackerViewProps {
  mode: "owner" | "demo";
  repository: ExpenseRepository;
  onLogout?: () => void | Promise<void>;
}

export default function ExpenseTrackerView({
  mode,
  repository,
  onLogout,
}: ExpenseTrackerViewProps) {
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
  const [isSessionExpiredOpen, setIsSessionExpiredOpen] = useState(false);

  // Handler jika mutasi atau kueri mengembalikan UNAUTHORIZED
  const handleUnauthorized = useCallback(() => {
    if (mode === "owner") {
      setIsSessionExpiredOpen(true);
    }
  }, [mode]);

  // Fetching data dan statistik melalui repository
  const loadData = useCallback(async () => {
    let isCurrent = true;

    try {
      const [historyResponse, statsResponse] = await Promise.all([
        repository.list({ limit: 100 }),
        repository.getStats(),
      ]);

      if (!isCurrent) return;

      if (!historyResponse.ok && historyResponse.code === "UNAUTHORIZED" && mode === "owner") {
        handleUnauthorized();
        return;
      }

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
  }, [repository, mode, handleUnauthorized]);

  // Inisialisasi pemuatan data awal
  useEffect(() => {
    let cleanupLoadData: (() => void) | undefined;

    const runLoad = async () => {
      cleanupLoadData = await loadData();
    };

    runLoad();

    return () => {
      if (cleanupLoadData) cleanupLoadData();
    };
  }, [loadData]);

  const handleEditClick = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsEditOpen(true);
  };

  const handleDeleteClick = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsDeleteOpen(true);
  };

  const handleResetDemo = async () => {
    if ("resetDemo" in repository && typeof (repository as { resetDemo?: () => Promise<void> }).resetDemo === "function") {
      await (repository as { resetDemo: () => Promise<void> }).resetDemo();
    }
    window.location.reload();
  };

  return (
    <div className="flex flex-col justify-between min-h-screen bg-[#0B0F17] text-white">
      {/* Banner Mode Demo Khusus Pengunjung Tanpa Login */}
      {mode === "demo" && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 text-center text-xs text-amber-300 font-medium flex items-center justify-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>
            <strong>MODE DEMO</strong> — data hanya di browser ini. Tidak ada data yang dikirim ke database cloud.
          </span>
          <button
            onClick={handleResetDemo}
            className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reset Demo
          </button>
        </div>
      )}

      <Header mode={mode} onLogout={onLogout} />

      <main className="px-5 py-4 space-y-6 flex-1 max-w-[480px] mx-auto w-full">
        {/* Summary Card berbasis Aggregation */}
        <SummaryCard stats={stats} />

        {/* Form Input Expense */}
        <ExpenseForm
          onSuccess={loadData}
          repository={repository}
          onUnauthorized={handleUnauthorized}
        />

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
        onUnauthorized={handleUnauthorized}
      />

      <DeleteExpenseModal
        expense={selectedExpense}
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onSuccess={loadData}
        repository={repository}
        onUnauthorized={handleUnauthorized}
      />

      {/* Modal Sesi Berakhir (Khusus Mode Owner) */}
      <SessionExpiredModal isOpen={isSessionExpiredOpen} />
    </div>
  );
}
