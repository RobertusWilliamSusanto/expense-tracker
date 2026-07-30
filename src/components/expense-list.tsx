import { Expense } from "@/types/expense";
import ExpenseItem from "@/components/expense-item";
import { Wallet } from "lucide-react";

interface ExpenseListProps {
  expenses: Expense[];
}

export default function ExpenseList({ expenses }: ExpenseListProps) {
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
        Riwayat Transaksi
      </h3>

      {expenses.length === 0 ? (
        /* Empty State */
        <div className="rounded-3xl border border-dashed border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-8 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 mb-3">
            <Wallet className="w-7 h-7" />
          </div>
          <h4 className="text-base font-bold text-gray-900 dark:text-white">
            Belum ada pengeluaran
          </h4>
          <p className="text-xs text-gray-400 mt-1 max-w-[240px]">
            Catat pengeluaran pertama Anda menggunakan form di atas.
          </p>
        </div>
      ) : (
        /* Transaction Cards List */
        <div className="space-y-2">
          {expenses.map((expense) => (
            <ExpenseItem key={expense.id} expense={expense} />
          ))}
        </div>
      )}
    </section>
  );
}