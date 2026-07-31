"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { expenseSchema, ExpenseFormData } from "@/types/expense";
import { createExpense } from "@/app/actions";
import CategoryCarousel from "@/components/category-carousel";
import { Loader2, Plus } from "lucide-react";

// 1. Tambahkan Interface Props untuk menerima onSuccess
interface ExpenseFormProps {
  onSuccess?: () => void;
}

export default function ExpenseForm({ onSuccess }: ExpenseFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      title: "",
      amount: undefined,
    },
  });

  const selectedTitle = watch("title");
  const { ref: registerTitleRef, ...titleRegisterProps } = register("title");

  const handleSelectCategory = (categoryLabel: string) => {
    setValue("title", categoryLabel, { shouldValidate: true });
    if (titleInputRef.current) {
      titleInputRef.current.focus();
    }
  };

  const onSubmit = async (data: ExpenseFormData) => {
    setServerError(null);
    const result = await createExpense(data);

    if (!result.success) {
      if (result.message) {
        setServerError(result.message);
      }
      return;
    }

    reset();
    
    // 2. Panggil callback onSuccess jika ada untuk me-load data statistik real-time
    if (onSuccess) {
      onSuccess();
    }

    if (titleInputRef.current) {
      titleInputRef.current.focus();
    }
  };

  return (
    <div className="space-y-3">
      {/* Premium Category Carousel */}
      <CategoryCarousel
        selectedCategory={selectedTitle}
        onSelectCategory={handleSelectCategory}
      />

      {/* Form Input Card */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-3xl border border-gray-800 bg-[#111827] p-5 shadow-sm space-y-4 transition-all"
      >
        {serverError && (
          <div className="rounded-xl border border-red-900/50 bg-red-950/40 p-3 text-xs text-red-400">
            {serverError}
          </div>
        )}

        {/* Input Pengeluaran */}
        <div className="rounded-2xl bg-gray-800/50 p-3.5 border border-transparent focus-within:border-gray-700 focus-within:bg-gray-900 transition-all">
          <label htmlFor="title" className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Pengeluaran
          </label>
          <input
            {...titleRegisterProps}
            ref={(e) => {
              registerTitleRef(e);
              titleInputRef.current = e;
            }}
            id="title"
            type="text"
            placeholder="Contoh: Makan siang"
            className="w-full bg-transparent text-sm font-semibold text-white outline-none placeholder:text-gray-500 mt-1"
            autoFocus
          />
          {errors.title && (
            <p className="mt-1 text-xs font-medium text-red-500">{errors.title.message}</p>
          )}
        </div>

        {/* Input Nominal */}
        <div className="rounded-2xl bg-gray-800/50 p-3.5 border border-transparent focus-within:border-gray-700 focus-within:bg-gray-900 transition-all">
          <label htmlFor="amount" className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Nominal
          </label>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-xl font-black text-white">Rp</span>
            <input
              {...register("amount", { valueAsNumber: true })}
              id="amount"
              type="number"
              placeholder="0"
              className="w-full bg-transparent text-xl font-black text-white outline-none placeholder:text-gray-700"
            />
          </div>
          {errors.amount && (
            <p className="mt-1 text-xs font-medium text-red-500">{errors.amount.message}</p>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-[52px] w-full rounded-xl bg-white text-sm font-bold text-gray-900 hover:bg-gray-100 active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md btn-press"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Tambah Pengeluaran</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}