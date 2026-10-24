"use client";

import { useMemo } from "react";
import { notFound } from "next/navigation";
import Home from "@/app/page";
import { LocalExpenseRepository } from "@/lib/demo/local-expense-repository";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function DevDemoPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const demoRepo = useMemo(() => new LocalExpenseRepository(), []);

  return (
    <div className="relative">
      {/* Banner Mode Demo Khusus Dev */}
      <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 text-center text-xs text-amber-300 font-medium flex items-center justify-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
        <span>
          <strong>MODE DEMO</strong> — data hanya di browser ini. Tidak ada data yang dikirim ke database cloud.
        </span>
        <button
          onClick={async () => {
            await demoRepo.resetDemo();
            window.location.reload();
          }}
          className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px] transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          Reset Demo
        </button>
      </div>

      <Home repository={demoRepo} />
    </div>
  );
}
