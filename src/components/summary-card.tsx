import { ExpenseStats } from "@/types/expense";
import { formatRupiah, formatRupiahCompact } from "@/lib/utils";

interface SummaryCardProps {
  stats: ExpenseStats;
}

export default function SummaryCard({ stats }: SummaryCardProps) {
  return (
    <section 
      aria-label="Ringkasan Pengeluaran"
      className="rounded-3xl bg-gradient-to-b from-gray-900 to-black text-white p-6 shadow-xl border border-gray-800/80 transition-all"
    >
      <h2 className="text-xs font-medium uppercase tracking-wider text-gray-400">
        Total Pengeluaran Bulan Ini
      </h2>
      <p className="text-3xl font-black tracking-tight text-white mt-1">
        {formatRupiah(stats.month_total)}
      </p>

      <div className="grid grid-cols-3 gap-2 border-t border-gray-800 pt-4 mt-6">
        <div>
          <span className="block text-[11px] font-medium text-gray-400">Hari ini</span>
          <p className="text-sm font-bold text-white mt-0.5">
            {formatRupiahCompact(stats.today_total)}
          </p>
        </div>
        <div>
          <span className="block text-[11px] font-medium text-gray-400">Minggu ini</span>
          <p className="text-sm font-bold text-white mt-0.5">
            {formatRupiahCompact(stats.week_total)}
          </p>
        </div>
        <div>
          <span className="block text-[11px] font-medium text-gray-400">Bulan ini</span>
          <p className="text-sm font-bold text-white mt-0.5">
            {formatRupiahCompact(stats.month_total)}
          </p>
        </div>
      </div>
    </section>
  );
}