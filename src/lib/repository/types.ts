import { Expense, ExpenseStats } from "@/types/expense";

export interface RepoResult<T = void> {
  ok: boolean;
  data?: T;
  code?: string;
}

export interface ExpenseRepository {
  list(options?: { limit?: number }): Promise<RepoResult<Expense[]>>;
  create(data: { title: string; amount: number }): Promise<RepoResult<Expense>>;
  update(id: number, data: { title: string; amount: number }): Promise<RepoResult<Expense>>;
  delete(id: number): Promise<RepoResult<void>>;
  getStats(): Promise<RepoResult<ExpenseStats>>;
  resetDemo?(): Promise<RepoResult<void>>;
}
