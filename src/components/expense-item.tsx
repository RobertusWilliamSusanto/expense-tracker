"use client";

import { Expense } from "@/types/expense";
import { formatDateWIB, formatRupiah, getCategoryEmoji } from "@/lib/utils";
import { Pencil, Trash2 } from "lucide-react";

interface ExpenseItemProps {
  expense: Expense;
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => void;
}

export default function ExpenseItem({
  expense,
  onEdit,
  onDelete,
}: ExpenseItemProps) {
  const emoji = getCategoryEmoji(expense.title);

  return (
    <div className="group rounded-2xl border border-gray-800 bg-[#111827] p-4 shadow-sm hover:border-gray-700 transition-all flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div 
          className="w-11 h-11 rounded-2xl bg-gray-800/80 flex items-center justify-center text-xl flex-shrink-0"
          aria-hidden="true"
        >
          {emoji}
        </div>
        <div>
          <p className="text-sm font-bold text-white leading-snug">
            {expense.title}
          </p>
          <p className="text-[11px] font-medium text-gray-400 mt-0.5">
            {formatDateWIB(expense.created_at)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Accessible Control Buttons */}
        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            aria-label={`Edit transaksi ${expense.title}`}
            onClick={() => onEdit(expense)}
            className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Hapus transaksi ${expense.title}`}
            onClick={() => onDelete(expense)}
            className="p-2 text-gray-400 hover:text-red-400 hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-sm font-black text-white whitespace-nowrap">
          {formatRupiah(expense.amount)}
        </p>
      </div>
    </div>
  );
}