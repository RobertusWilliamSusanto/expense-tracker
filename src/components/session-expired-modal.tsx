"use client";

import { LogIn, AlertCircle } from "lucide-react";
import Link from "next/link";

interface SessionExpiredModalProps {
  isOpen: boolean;
}

export default function SessionExpiredModal({ isOpen }: SessionExpiredModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-expired-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="w-full max-w-sm rounded-3xl bg-gray-900 border border-gray-800 p-6 shadow-2xl text-center">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-6 h-6" />
        </div>

        <h3
          id="session-expired-title"
          className="text-lg font-black text-white tracking-tight"
        >
          Sesi Berakhir
        </h3>

        <p className="text-xs text-gray-400 mt-2 leading-relaxed">
          Sesi Anda telah berakhir. Silakan masuk lagi untuk melanjutkan sinkronisasi data Anda.
        </p>

        <div className="mt-6">
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-bold text-sm transition-colors shadow-md shadow-emerald-500/10"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk Lagi</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
