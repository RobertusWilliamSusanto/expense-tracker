import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatRupiahCompact(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(1)}B`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `Rp ${(amount / 1_000).toFixed(0)}k`;
  }
  return formatRupiah(amount);
}

export function formatDateWIB(dateString: string): string {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return dateString;
  }
}

export function getCategoryEmoji(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes("makan") || lower.includes("nasi") || lower.includes("mie") || lower.includes("bakso") || lower.includes("soto")) return "🍜";
  if (lower.includes("kopi") || lower.includes("coffee") || lower.includes("teh") || lower.includes("cafe")) return "☕";
  if (lower.includes("bensin") || lower.includes("pertamax") || lower.includes("pertalite") || lower.includes("motor") || lower.includes("mobil")) return "⛽";
  if (lower.includes("belanja") || lower.includes("indomaret") || lower.includes("alfamart") || lower.includes("supermarket")) return "🛒";
  if (lower.includes("parkir") || lower.includes("tol")) return "🚗";
  if (lower.includes("listrik") || lower.includes("air") || lower.includes("wifi") || lower.includes("pulsa")) return "⚡";
  if (lower.includes("game") || lower.includes("hiburan")) return "🎮";
  if (lower.includes("obat") || lower.includes("sehat")) return "💊";
  return "💸";
}