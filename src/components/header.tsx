"use client";

import { User } from "lucide-react";

export default function Header() {
  const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <header className="sticky top-0 z-30 w-full bg-[#F8FAFC]/80 dark:bg-[#0B0F17]/80 backdrop-blur-xl px-5 py-3.5 flex items-center justify-between border-b border-gray-200/50 dark:border-gray-800/50">
      {/* Left: Avatar */}
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-800 border border-gray-300/60 dark:border-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-300">
          <User className="w-4 h-4" />
        </div>
      </div>

      {/* Center: App Title */}
      <h1 className="text-sm font-bold tracking-tight text-gray-900 dark:text-white uppercase">
        BetPay
      </h1>

      {/* Right: Date */}
      <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
        {todayFormatted}
      </span>
    </header>
  );
}