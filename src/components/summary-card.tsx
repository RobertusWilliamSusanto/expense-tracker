import { Expense } from "@/types/expense";
import { formatRupiah, formatRupiahCompact } from "@/lib/utils";

interface SummaryCardProps {
  expenses: Expense[];
}

export default function SummaryCard({ expenses }: SummaryCardProps) {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Total Bulan Ini
  const monthExpenses = expenses.filter((e) => {
    const d = new Date(e.created_at);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  });
  const monthTotal = monthExpenses.reduce((sum, e) => sum + e.amount, 0);

  // Total Hari Ini
  const todayExpenses = expenses.filter((e) => {
    const d = new Date(e.created_at);
    return d.toDateString() === now.toDateString();
  });
  const todayTotal = todayExpenses.reduce((sum, e) => sum + e.amount, 0);

  // Total Minggu Ini (7 Hari Terakhir)
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(now.getDate() - 7);
  const weekExpenses = expenses.filter((e) => new Date(e.created_at) >= oneWeekAgo);
  const weekTotal = weekExpenses.reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className="rounded-3xl bg-gradient-to-b from-gray-900 to-gray-800 dark:from-gray-900 dark:to-black text-white p-6 shadow-xl shadow-gray-900/10 transition-all">
      <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
        Total Pengeluaran Bulan Ini
      </p>
      <h2 className="text-3xl font-black tracking-tight text-white mt-1">
        {formatRupiah(monthTotal)}
      </h2>

      <div className="grid grid-cols-3 gap-2 border-t border-gray-700/60 pt-4 mt-6">
        <div>
          <p className="text-[11px] font-medium text-gray-400">Hari ini</p>
          <p className="text-sm font-bold text-white mt-0.5">
            {formatRupiahCompact(todayTotal)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-gray-400">Minggu ini</p>
          <p className="text-sm font-bold text-white mt-0.5">
            {formatRupiahCompact(weekTotal)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-gray-400">Bulan ini</p>
          <p className="text-sm font-bold text-white mt-0.5">
            {formatRupiahCompact(monthTotal)}
          </p>
        </div>
      </div>
    </div>
  );
}