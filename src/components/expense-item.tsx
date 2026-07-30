"use client";

import { useState } from "react";
import { Expense } from "@/types/expense";
import { formatDate, formatRupiah, getCategoryEmoji } from "@/lib/utils";
import { updateExpense, deleteExpense } from "@/app/actions";
import { Pencil, Trash2, Check, X, Loader2 } from "lucide-react";

interface ExpenseItemProps {
  expense: Expense;
}

export default function ExpenseItem({ expense }: ExpenseItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(expense.title);
  const [editAmount, setEditAmount] = useState<number | "">(expense.amount);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSave = async () => {
    if (!editTitle || editAmount === "" || Number(editAmount) <= 0) {
      alert("Mohon isi pengeluaran dan nominal yang valid (> 0)");
      return;
    }

    setIsSubmitting(true);
    const result = await updateExpense(expense.id, {
      title: editTitle,
      amount: Number(editAmount),
    });
    setIsSubmitting(false);

    if (result.success) {
      setIsEditing(false);
    } else {
      alert(result.message || "Gagal memperbarui data");
    }
  };

  const handleDelete = async () => {
    if (!confirm("Apakah Anda yakin ingin menghapus pengeluaran ini?")) {
      return;
    }

    setIsDeleting(true);
    const result = await deleteExpense(expense.id);
    setIsDeleting(false);

    if (!result.success) {
      alert(result.message || "Gagal menghapus data");
    }
  };

  const emoji = getCategoryEmoji(expense.title);

  return (
    <div className="group rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-sm hover:shadow-md transition-all">
      {isEditing ? (
        /* Edit Mode */
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="w-1/2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-1.5 text-xs font-semibold text-gray-900 dark:text-white outline-none"
            placeholder="Pengeluaran"
          />
          <input
            type="number"
            value={editAmount}
            onChange={(e) =>
              setEditAmount(e.target.value === "" ? "" : Number(e.target.value))
            }
            className="w-1/3 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-1.5 text-xs font-bold text-gray-900 dark:text-white text-right outline-none"
            placeholder="Nominal"
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleSave}
              disabled={isSubmitting}
              className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg transition-colors"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Display Card Mode */
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-xl flex-shrink-0">
              {emoji}
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-white leading-snug">
                {expense.title}
              </p>
              <p className="text-[11px] font-medium text-gray-400 mt-0.5">
                {formatDate(expense.created_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Actions (Always visible on mobile, hover on desktop) */}
            <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                title="Edit Transaksi"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                title="Hapus Transaksi"
              >
                {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              </button>
            </div>

            <p className="text-sm font-black text-gray-900 dark:text-white whitespace-nowrap">
              {formatRupiah(expense.amount)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}