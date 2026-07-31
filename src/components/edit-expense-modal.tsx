"use client";

import { useState, useEffect } from "react";
import { Expense } from "@/types/expense";
import { updateExpense } from "@/app/actions";
import { X, Loader2, Check } from "lucide-react";
import { getCategoryEmoji } from "@/lib/utils";

interface EditExpenseModalProps {
  expense: Expense | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditExpenseModal({
  expense,
  isOpen,
  onClose,
  onSuccess,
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
            type="button"
            onClick={onClose}
            className="p-1 rounded-xl text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-950/50 border border-red-800 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Form Input */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl bg-gray-800/50 p-3.5 border border-gray-700/60 focus-within:border-gray-500 transition-all">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Nama Pengeluaran
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-transparent text-sm font-semibold text-white outline-none mt-1"
              placeholder="Contoh: Makan siang"
              required
            />
          </div>

          <div className="rounded-2xl bg-gray-800/50 p-3.5 border border-gray-700/60 focus-within:border-gray-500 transition-all">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Nominal
            </label>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-xl font-black text-white">Rp</span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-full bg-transparent text-xl font-black text-white outline-none"
                placeholder="0"
                required
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-1/2 h-11 rounded-xl bg-gray-800 text-xs font-bold text-gray-300 hover:bg-gray-700 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-1/2 h-11 rounded-xl bg-white text-xs font-bold text-gray-900 hover:bg-gray-100 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Simpan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}