import { z } from "zod";

export interface Expense {
  id: number;
  created_at: string;
  title: string;
  amount: number;
  user_id?: string | null;
}

export interface ExpenseStats {
  today_total: number;
  week_total: number;
  month_total: number;
  grand_total: number;
}

export const expenseSchema = z.object({
  title: z
    .string()
    .min(1, "Nama pengeluaran wajib diisi")
    .max(100, "Nama pengeluaran maksimal 100 karakter"),
  amount: z
    .number({ message: "Nominal harus berupa angka" })
    .positive("Nominal harus lebih dari 0"),
});

export type ExpenseFormData = z.infer<typeof expenseSchema>;

export interface QuickChip {
  id: string;
  label: string;
  emoji: string;
}

/**
 * Tempat tunggal pembentuk payload insert tabel expenses.
 * PENTING: Insert memakai user_id eksplisit dan BERGANTUNG pada kolom user_id
 * di database produksi yang belum terbukti eksistensinya.
 * Status: TERBLOKIR menunggu introspeksi (L5).
 */
export function buildExpenseInsertPayload(
  data: { title: string; amount: number },
  userId?: string | null
): { title: string; amount: number; user_id?: string } {
  const payload: { title: string; amount: number; user_id?: string } = {
    title: data.title,
    amount: data.amount,
  };
  if (userId) {
    payload.user_id = userId;
  }
  return payload;
}
