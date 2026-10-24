"use client";

import { useState } from "react";
import { Expense } from "@/types/expense";
import { ExpenseRepository } from "@/lib/repository/types";
import { deleteExpense } from "@/app/actions";
import { Trash2, Loader2, AlertTriangle } from "lucide-react";

interface DeleteExpenseModalProps {
  expense: Expense | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  repository?: ExpenseRepository;
}

export default function DeleteExpenseModal({
  expense,
  isOpen,
  onClose,
  onSuccess,
  repository,
}: DeleteExpenseModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  if (!isOpen || !expense) return null;

  const handleDelete = async () => {
    setIsDeleting(true);

    if (repository) {
      const res = await repository.delete(expense.id);
      setIsDeleting(false);

      if (res.ok) {
        onSuccess();
        onClose();
      } else {
        alert(res.code || "Gagal menghapus data");
      }
    } else {
      const res = await deleteExpense(expense.id);
      setIsDeleting(false);

      if (res.success) {
        onSuccess();
        onClose();
      } else {
        alert(res.message || "Gagal menghapus data");
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-[360px] rounded-3xl border border-gray-800 bg-[#111827] p-6 shadow-2xl space-y-4 text-center text-white">
        <div className="w-12 h-12 rounded-2xl bg-red-950/60 border border-red-800/80 text-red-500 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>

        <div>
          <h3 className="text-base font-bold text-white">Hapus Transaksi?</h3>
          <p className="text-xs text-gray-400 mt-1">
            Transaksi <span className="font-semibold text-white">&quot;{expense.title}&quot;</span> akan dihapus secara permanen.
          </p>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="w-1/2 h-11 rounded-xl bg-gray-800 text-xs font-bold text-gray-300 hover:bg-gray-700 transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="w-1/2 h-11 rounded-xl bg-red-600 text-xs font-bold text-white hover:bg-red-500 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Trash2 className="w-4 h-4 stroke-[2.5]" />
                <span>Hapus</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
