import { describe, it, expect } from "vitest";
import { ExpenseRepository, RepoResult } from "@/lib/repository/types";
import { Expense, ExpenseStats } from "@/types/expense";
import { SupabaseExpenseRepository } from "@/lib/repository/supabase-expense-repository";

class FakeExpenseRepository implements ExpenseRepository {
  private items: Expense[] = [
    {
      id: 101,
      title: "Uji Saldo Awal",
      amount: 50000,
      created_at: new Date().toISOString(),
      user_id: "fake-user",
    },
  ];

  async list(options?: { limit?: number }): Promise<RepoResult<Expense[]>> {
    const limit = options?.limit ?? 100;
    return {
      ok: true,
      data: [...this.items].slice(0, limit),
    };
  }

  async create(data: { title: string; amount: number }): Promise<RepoResult<Expense>> {
    const newItem: Expense = {
      id: this.items.length + 101,
      title: data.title,
      amount: data.amount,
      created_at: new Date().toISOString(),
      user_id: "fake-user",
    };
    this.items.push(newItem);
    return { ok: true, data: newItem };
  }

  async update(
    id: number,
    data: { title: string; amount: number }
  ): Promise<RepoResult<Expense>> {
    const index = this.items.findIndex((i) => i.id === id);
    if (index === -1) {
      return { ok: false, code: "NOT_FOUND" };
    }
    const updated = { ...this.items[index], title: data.title, amount: data.amount };
    this.items[index] = updated;
    return { ok: true, data: updated };
  }

  async delete(id: number): Promise<RepoResult<void>> {
    const index = this.items.findIndex((i) => i.id === id);
    if (index === -1) {
      return { ok: false, code: "NOT_FOUND" };
    }
    this.items.splice(index, 1);
    return { ok: true };
  }

  async getStats(): Promise<RepoResult<ExpenseStats>> {
    const total = this.items.reduce((sum, item) => sum + item.amount, 0);
    return {
      ok: true,
      data: {
        today_total: total,
        week_total: total,
        month_total: total,
        grand_total: total,
      },
    };
  }
}

describe("Repository Abstraction & Owner Contract", () => {
  it("membuktikan repositori palsu mengeksekusi operasi CRUD dan stats secara konsisten", async () => {
    const fakeRepo = new FakeExpenseRepository();

    // 1. Initial list
    const initialList = await fakeRepo.list();
    expect(initialList.ok).toBe(true);
    expect(initialList.data?.length).toBe(1);
    expect(initialList.data?.[0].title).toBe("Uji Saldo Awal");

    // 2. Create
    const createRes = await fakeRepo.create({ title: "Makan Malam", amount: 40000 });
    expect(createRes.ok).toBe(true);
    expect(createRes.data?.title).toBe("Makan Malam");

    const listAfterCreate = await fakeRepo.list();
    expect(listAfterCreate.data?.length).toBe(2);

    // 3. Stats
    const statsRes = await fakeRepo.getStats();
    expect(statsRes.ok).toBe(true);
    expect(statsRes.data?.grand_total).toBe(90000);

    // 4. Update
    const updateRes = await fakeRepo.update(createRes.data!.id, {
      title: "Makan Malam Mewah",
      amount: 60000,
    });
    expect(updateRes.ok).toBe(true);
    expect(updateRes.data?.title).toBe("Makan Malam Mewah");

    // 5. Delete
    const deleteRes = await fakeRepo.delete(createRes.data!.id);
    expect(deleteRes.ok).toBe(true);

    const listAfterDelete = await fakeRepo.list();
    expect(listAfterDelete.data?.length).toBe(1);
  });

  it("memastikan SupabaseExpenseRepository memenuhi kontrak ExpenseRepository tanpa kekurangan method", () => {
    // Verifikasi bahwa instance SupabaseExpenseRepository memiliki method kontrak yang sama
    const proto = SupabaseExpenseRepository.prototype;
    expect(typeof proto.list).toBe("function");
    expect(typeof proto.create).toBe("function");
    expect(typeof proto.update).toBe("function");
    expect(typeof proto.delete).toBe("function");
    expect(typeof proto.getStats).toBe("function");
  });
});
