"use client";

import { User, LogOut } from "lucide-react";

interface HeaderProps {
  mode?: "owner" | "demo";
  onLogout?: () => void | Promise<void>;
}

export default function Header({ mode = "demo", onLogout }: HeaderProps) {
  const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <header className="sticky top-0 z-30 w-full bg-[#F8FAFC]/80 dark:bg-[#0B0F17]/80 backdrop-blur-xl px-5 py-3.5 flex items-center justify-between border-b border-gray-200/50 dark:border-gray-800/50">
      {/* Left: Avatar & Mode Status */}
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-800 border border-gray-300/60 dark:border-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-300">
          <User className="w-4 h-4" />
        </div>
        {mode === "owner" && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded-full">
            Pemilik
          </span>
        )}
      </div>

      {/* Center: App Title */}
      <h1 className="text-sm font-bold tracking-tight text-gray-900 dark:text-white uppercase">
        BetPay
      </h1>

      {/* Right: Date & Logout Button (Khusus Mode Owner) */}
      <div className="flex items-center gap-2.5">
        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
          {todayFormatted}
        </span>
        {mode === "owner" && onLogout && (
          <button
            onClick={onLogout}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 hover:text-white text-xs font-medium transition-colors cursor-pointer"
            title="Keluar dari akun pemilik"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        )}
      </div>
    </header>
  );
}
