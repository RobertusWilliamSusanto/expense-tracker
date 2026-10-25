"use server";

import { createClient } from "@/lib/supabase/server";
import { expenseSchema, ExpenseStats } from "@/types/expense";
import { revalidatePath } from "next/cache";
import { assertSupabaseMutationAllowed } from "@/lib/guard/env-guard";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

export async function loginAction(formData: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; code?: string; message?: string }> {
  const validated = loginSchema.safeParse(formData);
  if (!validated.success) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "Email atau password salah",
    };
  }

  const { email, password } = validated.data;
  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    const isRateLimited =
      error.status === 429 ||
      error.code === "over_request_rate_limit" ||
      error.message?.toLowerCase().includes("rate limit");

    if (isRateLimited) {
      return {
        ok: false,
        code: "RATE_LIMITED",
        message: "Terlalu banyak percobaan, coba lagi beberapa menit lagi.",
      };
    }

    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "Email atau password salah",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function logoutAction(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "global" });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createExpense(formData: { title: string; amount: number }) {
  // Lapis 1: Env Guard
  const guard = assertSupabaseMutationAllowed();
  if (!guard.allowed) {
    return {
      ok: false,
      success: false,
      code: guard.reason,
      message: guard.reason,
    };
  }

  // Lapis 2: Guard Identitas Pemilik (getUser)
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      ok: false,
      success: false,
      code: "UNAUTHORIZED",
      message: "Akses ditolak. Sesi pemilik tidak valid atau telah berakhir.",
    };
  }

  // Lapis 3: Proses Validasi & Mutasi
  const validatedFields = expenseSchema.safeParse(formData);
  if (!validatedFields.success) {
    return {
      ok: false,
      success: false,
      code: "VALIDATION_ERROR",
      error: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { title, amount } = validatedFields.data;
  const payload = {
    title,
    amount,
    user_id: user.id,
  };

  const { error } = await supabase.from("expenses").insert([payload]);

  if (error) {
    return {
      ok: false,
      success: false,
      code: error.code || "DB_INSERT_ERROR",
      message: "Gagal menyimpan pengeluaran. Silakan coba beberapa saat lagi.",
    };
  }

  revalidatePath("/");
  return { ok: true, success: true };
}

export async function updateExpense(
  id: number,
  formData: { title: string; amount: number }
) {
  // Lapis 1: Env Guard
  const guard = assertSupabaseMutationAllowed();
  if (!guard.allowed) {
    return {
      ok: false,
      success: false,
      code: guard.reason,
      message: guard.reason,
    };
  }

  // Lapis 2: Guard Identitas Pemilik (getUser)
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      ok: false,
      success: false,
      code: "UNAUTHORIZED",
      message: "Akses ditolak. Sesi pemilik tidak valid atau telah berakhir.",
    };
  }

  // Lapis 3: Proses Validasi & Mutasi
  const validatedFields = expenseSchema.safeParse(formData);
  if (!validatedFields.success) {
    return {
      ok: false,
      success: false,
      code: "VALIDATION_ERROR",
      error: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { title, amount } = validatedFields.data;
  const { error } = await supabase
    .from("expenses")
    .update({ title, amount })
    .eq("id", id);

  if (error) {
    return {
      ok: false,
      success: false,
      code: error.code || "DB_UPDATE_ERROR",
      message: "Gagal memperbarui pengeluaran. Silakan coba beberapa saat lagi.",
    };
  }

  revalidatePath("/");
  return { ok: true, success: true };
}

export async function deleteExpense(id: number) {
  // Lapis 1: Env Guard
  const guard = assertSupabaseMutationAllowed();
  if (!guard.allowed) {
    return {
      ok: false,
      success: false,
      code: guard.reason,
      message: guard.reason,
    };
  }

  // Lapis 2: Guard Identitas Pemilik (getUser)
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      ok: false,
      success: false,
      code: "UNAUTHORIZED",
      message: "Akses ditolak. Sesi pemilik tidak valid atau telah berakhir.",
    };
  }

  // Lapis 3: Proses Mutasi
  const { error } = await supabase.from("expenses").delete().eq("id", id);

  if (error) {
    return {
      ok: false,
      success: false,
      code: error.code || "DB_DELETE_ERROR",
      message: "Gagal menghapus pengeluaran. Silakan coba beberapa saat lagi.",
    };
  }

  revalidatePath("/");
  return { ok: true, success: true };
}

export async function fetchExpenseStats(): Promise<ExpenseStats> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      today_total: 0,
      week_total: 0,
      month_total: 0,
      grand_total: 0,
    };
  }

  const { data, error } = await supabase.rpc("get_expense_stats", {
    p_user_id: user.id,
  });

  if (error || !data || data.length === 0) {
    return {
      today_total: 0,
      week_total: 0,
      month_total: 0,
      grand_total: 0,
    };
  }

  return {
    today_total: Number(data[0].today_total),
    week_total: Number(data[0].week_total),
    month_total: Number(data[0].month_total),
    grand_total: Number(data[0].grand_total),
  };
}
