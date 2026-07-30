import { formatRupiah } from "@/lib/utils";

interface BottomTotalProps {
  totalAmount: number;
}

export default function BottomTotal({ totalAmount }: BottomTotalProps) {
  return (
    <div className="sticky bottom-0 z-30 w-full bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border-t border-gray-200/80 dark:border-gray-800 px-5 py-3.5 flex items-center justify-between shadow-lg">
      <div>
        <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
          TOTAL PENGELUARAN
        </span>
        <p className="text-lg font-black tracking-tight text-gray-900 dark:text-white">
          {formatRupiah(totalAmount)}
        </p>
      </div>

      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/50 dark:border-emerald-800/50 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span>Real-time</span>
      </div>
    </div>
  );
}