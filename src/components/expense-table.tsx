"use client";

import { useState } from "react";
import { Expense } from "@/types/expense";
import { formatDate, formatRupiah } from "@/lib/utils";
import { updateExpense, deleteExpense } from "@/app/actions";
import { Pencil, Check, X, Trash2 } from "lucide-react";

interface ExpenseTableProps {
  expenses: Expense[];
}

export default function ExpenseTable({ expenses }: ExpenseTableProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState<number | "">("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Perhitungan total pengeluaran secara real-time
  const totalAmount = expenses.reduce((acc, curr) => acc + curr.amount, 0);

  const handleStartEdit = (expense: Expense) => {
    setEditingId(expense.id);
    setEditTitle(expense.title);
    setEditAmount(expense.amount);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditTitle("");
    setEditAmount("");
  };

  const handleSaveEdit = async (id: number) => {
    if (!editTitle || editAmount === "" || Number(editAmount) <= 0) {
      alert("Mohon isi nama pengeluaran dan nominal yang valid (> 0)");
      return;
    }

    setIsSubmitting(true);
    const result = await updateExpense(id, {
      title: editTitle,
      amount: Number(editAmount),
    });
    setIsSubmitting(false);

    if (result.success) {
      setEditingId(null);
    } else {
      alert(result.message || "Gagal memperbarui data");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Apakah Anda yakin ingin menghapus pengeluaran ini?")) {
      return;
    }

    setDeletingId(id);
    const result = await deleteExpense(id);
    setDeletingId(null);

    if (!result.success) {
      alert(result.message || "Gagal menghapus data");
    }
  };

  if (expenses.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center bg-white">
        <p className="text-sm text-gray-500">Belum ada pengeluaran tercatat.</p>
        <p className="text-xs text-gray-400 mt-1">
          Gunakan form di atas untuk mencatat pengeluaran pertama Anda.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
            <tr>
              <th scope="col" className="px-3 py-3">Tanggal</th>
              <th scope="col" className="px-3 py-3">Pengeluaran</th>
              <th scope="col" className="px-3 py-3 text-right">Nominal</th>
              <th scope="col" className="px-3 py-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {expenses.map((expense) => {
              const isEditing = editingId === expense.id;
              const isDeleting = deletingId === expense.id;

              return (
                <tr key={expense.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-gray-500">
                    {formatDate(expense.created_at)}
                  </td>

                  <td className="px-3 py-3 font-medium text-gray-900">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-black"
                      />
                    ) : (
                      expense.title
                    )}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-gray-900">
                    {isEditing ? (
                      <input
                        type="number"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-24 px-2 py-1 text-xs text-right border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-black"
                      />
                    ) : (
                      formatRupiah(expense.amount)
                    )}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3 text-center">
                    {isEditing ? (
                      <div className="flex items-center justify-center space-x-1">
                        <button
                          onClick={() => handleSaveEdit(expense.id)}
                          disabled={isSubmitting}
                          className="p-1 text-green-600 hover:bg-green-50 rounded transition-colors disabled:opacity-50"
                          title="Simpan Perubahan"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={handleCancelEdit}
                          disabled={isSubmitting}
                          className="p-1 text-gray-400 hover:bg-gray-100 rounded transition-colors"
                          title="Batal"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center space-x-1">
                        <button
                          onClick={() => handleStartEdit(expense)}
                          className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
                          title="Edit Transaksi"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(expense.id)}
                          disabled={isDeleting}
                          className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                          title="Hapus Transaksi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {/* Section Total Otomatis di Paling Bawah Tabel */}
          <tfoot className="border-t-2 border-gray-200 bg-gray-50 font-bold">
            <tr>
              <td colSpan={2} className="px-3 py-3 text-xs uppercase tracking-wider text-gray-700">
                Total Pengeluaran
              </td>
              <td className="px-3 py-3 text-right text-base text-gray-900">
                {formatRupiah(totalAmount)}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}