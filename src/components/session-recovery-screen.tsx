import React from "react";
import Link from "next/link";
import { AlertTriangle, LogIn, Eye } from "lucide-react";

export interface SessionRecoveryScreenProps {
  isServiceUnavailable?: boolean;
}

export default function SessionRecoveryScreen({
  isServiceUnavailable = false,
}: SessionRecoveryScreenProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0B0F17] text-white px-5 py-8">
      <div className="w-full max-w-sm rounded-3xl bg-gray-900 border border-gray-800 p-6 shadow-2xl text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <h1 className="text-lg font-black text-white tracking-tight">
          {isServiceUnavailable
            ? "Layanan Tidak Terjangkau"
            : "Sesi Berakhir atau Tidak Valid"}
        </h1>

        <p className="text-xs text-gray-400 leading-relaxed">
          {isServiceUnavailable
            ? "Layanan autentikasi saat ini tidak dapat dihubungi. Silakan periksa koneksi Anda atau coba beberapa saat lagi."
            : "Sesi akun pemilik Anda telah berakhir atau tidak valid. Silakan masuk kembali untuk melanjutkan sinkronisasi data cloud Anda."}
        </p>

        <div className="pt-2 space-y-2.5">
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-bold text-sm transition-colors shadow-md shadow-emerald-500/10"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk Lagi</span>
          </Link>

          <Link
            href="/?demo=1"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white font-medium text-xs border border-gray-700/80 transition-colors"
          >
            <Eye className="w-4 h-4" />
            <span>Lihat Demo</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
