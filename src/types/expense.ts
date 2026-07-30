import { z } from "zod";

export interface Expense {
  id: number;
  created_at: string;
  title: string;
  amount: number;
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