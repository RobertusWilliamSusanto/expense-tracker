import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Format Angka ke Rupiah Lengkap (contoh: Rp 1.250.000)
export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

// Format Ringkas (contoh: Rp 120k, Rp 1.25M)
export function formatRupiahCompact(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(2)}B`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (amount >= 1_000) {
    return `Rp ${(amount / 1_000).toFixed(0)}k`;
  }
  return formatRupiah(amount);
}

// Format Tanggal Cerdas
export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();

  const isToday = date.toDateString() === now.toDateString();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const timeStr = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

  if (isToday) return `Hari ini, ${timeStr}`;
  if (isYesterday) return `Kemarin, ${timeStr}`;

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// Penentu Emoji Otomatis berdasarkan Judul Transaksi
export function getCategoryEmoji(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes("makan") || lower.includes("nasi") || lower.includes("mie") || lower.includes("bakso") || lower.includes("soto")) return "🍜";
  if (lower.includes("kopi") || lower.includes("coffee") || lower.includes("teh") || lower.includes("cafe")) return "☕";
  if (lower.includes("bensin") || lower.includes("pertamax") || lower.includes("pertalite") || lower.includes("motor") || lower.includes("mobil")) return "⛽";
  if (lower.includes("belanja") || lower.includes("indomaret") || lower.includes("alfamart") || lower.includes("supermarket")) return "🛒";
  if (lower.includes("parkir") || lower.includes("tol")) return "🚗";
  if (lower.includes("listrik") || lower.includes("air") || lower.includes("wifi") || lower.includes("pulsa")) return "⚡";
  return "💸";
}