"use client";

import { useState, useEffect } from "react";
import { Expense } from "@/types/expense";
import { ExpenseRepository } from "@/lib/repository/types";
import { updateExpense } from "@/app/actions";
import { X, Loader2, Check } from "lucide-react";
import { getCategoryEmoji } from "@/lib/utils";

interface EditExpenseModalProps {
  expense: Expense | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  repository?: ExpenseRepository;
}

export default function EditExpenseModal({
  expense,
  isOpen,
  onClose,
  onSuccess,
  repository,
}: EditExpenseModalProps) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (expense) {
      setTitle(expense.title);
      setAmount(expense.amount);
      setErrorMsg(null);
    }
  }, [expense]);

  if (!isOpen || !expense) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || amount === "" || Number(amount) <= 0) {
      setErrorMsg("Mohon isi nama pengeluaran dan nominal yang valid (> 0)");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    if (repository) {
      const res = await repository.update(expense.id, {
        title,
        amount: Number(amount),
      });

      setIsSubmitting(false);

      if (res.ok) {
        onSuccess();
        onClose();
      } else {
        setErrorMsg(res.code || "Gagal memperbarui pengeluaran");
      }
    } else {
      const res = await updateExpense(expense.id, {
        title,
        amount: Number(amount),
      });

      setIsSubmitting(false);

      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setErrorMsg(res.message || "Gagal memperbarui pengeluaran");
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-[400px] rounded-3xl border border-gray-800 bg-[#111827] p-6 shadow-2xl space-y-5 text-white">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-gray-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">{getCategoryEmoji(title || expense.title)}</span>
            <h3 className="text-base font-bold text-white">Edit Transaksi</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1 text-gray-400 hover:bg-gray-800 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-400 text-xs">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1.5 block">
              Nama Pengeluaran
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Kopi Kenangan"
              className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-2xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition-all duration-200"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1.5 block">
              Nominal (Rp)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-semibold">
                Rp
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) =>
                  setAmount(e.target.value === "" ? "" : Number(e.target.value))
                }
                placeholder="0"
                className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-2xl pl-12 pr-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition-all duration-200"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold py-3 px-4 rounded-2xl transition-all duration-200 text-sm"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-bold py-3 px-4 rounded-2xl transition-all duration-200 flex items-center justify-center gap-1.5 text-sm shadow-lg shadow-emerald-500/20 active:scale-[0.99]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-gray-950" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>Perbarui</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
