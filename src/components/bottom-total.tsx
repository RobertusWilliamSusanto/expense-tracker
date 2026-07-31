import { formatRupiah } from "@/lib/utils";

interface BottomTotalProps {
  grandTotal: number;
}

export default function BottomTotal({ grandTotal }: BottomTotalProps) {
  return (
    <div className="sticky bottom-0 z-30 w-full bg-[#0B0F17]/90 backdrop-blur-xl border-t border-gray-800 px-5 py-3.5 flex items-center justify-between shadow-lg">
      <div>
        <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
          TOTAL PENGELUARAN
        </span>
        <p className="text-lg font-black tracking-tight text-white">
          {formatRupiah(grandTotal)}
        </p>
      </div>

      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 text-[11px] font-bold">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span>Real-time</span>
      </div>
    </div>
  );
}