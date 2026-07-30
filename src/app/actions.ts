"use server";

import { createClient } from "@/lib/supabase/server";
import { expenseSchema } from "@/types/expense";
import { revalidatePath } from "next/cache";

export async function createExpense(formData: { title: string; amount: number }) {
  const validatedFields = expenseSchema.safeParse(formData);

  if (!validatedFields.success) {
    return {
      success: false,
      error: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { title, amount } = validatedFields.data;
  const supabase = await createClient();

  // Dapatkan session user aktif (jika menggunakan auth)
  const { data: { user } } = await supabase.auth.getUser();

  // Susun payload transaksi
  const payload: { title: string; amount: number; user_id?: string } = {
    title,
    amount,
  };

  if (user) {
    payload.user_id = user.id;
  }

  // Simpan data ke Supabase (Sekarang sudah lolos RLS Policy!)
  const { error } = await supabase.from("expenses").insert([payload]);

  if (error) {
    console.error("Supabase RLS Error:", error);
    return {
      success: false,
      message: "Gagal menyimpan pengeluaran: " + error.message,
    };
  }

  revalidatePath("/");
  return { success: true };
}

export async function updateExpense(
  id: number,
  formData: { title: string; amount: number }
) {
  const validatedFields = expenseSchema.safeParse(formData);

  if (!validatedFields.success) {
    return {
      success: false,
      error: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { title, amount } = validatedFields.data;
  const supabase = await createClient();

  const { error } = await supabase
    .from("expenses")
    .update({ title, amount })
    .eq("id", id);

  if (error) {
    return {
      success: false,
      message: "Gagal memperbarui pengeluaran: " + error.message,
    };
  }

  revalidatePath("/");
  return { success: true };
}

export async function deleteExpense(id: number) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id);

  if (error) {
    return {
      success: false,
      message: "Gagal menghapus pengeluaran: " + error.message,
    };
  }

  revalidatePath("/");
  return { success: true };
}