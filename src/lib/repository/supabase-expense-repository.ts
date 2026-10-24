import { Expense, ExpenseStats } from "@/types/expense";
import { ExpenseRepository, RepoResult } from "@/lib/repository/types";
import { createClient } from "@/lib/supabase/client";
import { assertSupabaseMutationAllowed } from "@/lib/guard/env-guard";
import {
  createExpense,
  updateExpense,
  deleteExpense,
  fetchExpenseStats,
} from "@/app/actions";

export class SupabaseExpenseRepository implements ExpenseRepository {
  private supabase = createClient();

  async list(options?: { limit?: number }): Promise<RepoResult<Expense[]>> {
    try {
      const limit = options?.limit ?? 100;
      const { data, error } = await this.supabase
        .from("expenses")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) {
        return { ok: false, code: error.code || "DB_FETCH_ERROR" };
      }

      return { ok: true, data: data as Expense[] };
    } catch {
      return { ok: false, code: "UNEXPECTED_ERROR" };
    }
  }

  async create(data: { title: string; amount: number }): Promise<RepoResult<Expense>> {
    const guard = assertSupabaseMutationAllowed();
    if (!guard.allowed) {
      return { ok: false, code: guard.reason };
    }

    try {
      const result = await createExpense(data);
      if (!result.success) {
        return { ok: false, code: result.message || "CREATE_EXPENSE_FAILED" };
      }
      return { ok: true };
    } catch {
      return { ok: false, code: "UNEXPECTED_ERROR" };
    }
  }

  async update(
    id: number,
    data: { title: string; amount: number }
  ): Promise<RepoResult<Expense>> {
    const guard = assertSupabaseMutationAllowed();
    if (!guard.allowed) {
      return { ok: false, code: guard.reason };
    }

    try {
      const result = await updateExpense(id, data);
      if (!result.success) {
        return { ok: false, code: result.message || "UPDATE_EXPENSE_FAILED" };
      }
      return { ok: true };
    } catch {
      return { ok: false, code: "UNEXPECTED_ERROR" };
    }
  }

  async delete(id: number): Promise<RepoResult<void>> {
    const guard = assertSupabaseMutationAllowed();
    if (!guard.allowed) {
      return { ok: false, code: guard.reason };
    }

    try {
      const result = await deleteExpense(id);
      if (!result.success) {
        return { ok: false, code: result.message || "DELETE_EXPENSE_FAILED" };
      }
      return { ok: true };
    } catch {
      return { ok: false, code: "UNEXPECTED_ERROR" };
    }
  }

  async getStats(): Promise<RepoResult<ExpenseStats>> {
    try {
      const stats = await fetchExpenseStats();
      return { ok: true, data: stats };
    } catch {
      return { ok: false, code: "STATS_FETCH_ERROR" };
    }
  }
}
