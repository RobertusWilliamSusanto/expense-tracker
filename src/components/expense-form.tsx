"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { expenseSchema, ExpenseFormData } from "@/types/expense";
import { ExpenseRepository } from "@/lib/repository/types";
import { createExpense } from "@/app/actions";
import CategoryCarousel from "@/components/category-carousel";
import { Loader2, Plus } from "lucide-react";

interface ExpenseFormProps {
  onSuccess?: () => void;
  repository?: ExpenseRepository;
}

export default function ExpenseForm({ onSuccess, repository }: ExpenseFormProps) {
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

    if (repository) {
      const result = await repository.create(data);
      if (!result.ok) {
        setServerError(result.code || "Gagal menyimpan pengeluaran. Silakan coba beberapa saat lagi.");
        return;
      }
    } else {
      const result = await createExpense(data);
      if (!result.success) {
        if (result.message) {
          setServerError(result.message);
        }
        return;
      }
    }

    reset();

    if (onSuccess) {
      onSuccess();
    }
  };

  return (
    <div className="bg-gray-900/60 backdrop-blur-xl border border-gray-800/80 rounded-3xl p-5 shadow-2xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-400 text-xs">
            {serverError}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1.5 block">
              Nama Pengeluaran
            </label>
            <input
              {...titleRegisterProps}
              ref={(e) => {
                registerTitleRef(e);
                titleInputRef.current = e;
              }}
              placeholder="Contoh: Kopi Kenangan, Bensin"
              className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-2xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition-all duration-200"
            />
            {errors.title && (
              <p className="text-rose-400 text-xs mt-1.5 ml-1">{errors.title.message}</p>
            )}
          </div>

          {/* Quick Select Category Carousel */}
          <div>
            <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2 block">
              Pilih Cepat Kategori
            </label>
            <CategoryCarousel
              onSelectCategory={handleSelectCategory}
              selectedCategory={selectedTitle}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1.5 block">
              Nominal (Rp)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-semibold">
                Rp
              </span>
              <input
                type="number"
                {...register("amount", { valueAsNumber: true })}
                placeholder="0"
                className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-2xl pl-12 pr-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition-all duration-200"
              />
            </div>
            {errors.amount && (
              <p className="text-rose-400 text-xs mt-1.5 ml-1">{errors.amount.message}</p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-gray-950 font-bold py-3.5 px-4 rounded-2xl transition-all duration-200 flex items-center justify-center gap-2 text-sm shadow-lg shadow-emerald-500/20 active:scale-[0.99] cursor-pointer mt-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-gray-950" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <>
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Tambah Pengeluaran</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
