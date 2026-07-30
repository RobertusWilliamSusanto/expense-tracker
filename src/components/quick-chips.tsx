"use client";

import { QuickChip } from "@/types/expense";

const CHIPS: QuickChip[] = [
  { id: "1", label: "Makan", emoji: "🍜" },
  { id: "2", label: "Kopi", emoji: "☕" },
  { id: "3", label: "Bensin", emoji: "⛽" },
  { id: "4", label: "Belanja", emoji: "🛒" },
  { id: "5", label: "Parkir", emoji: "🚗" },
];

interface QuickChipsProps {
  onSelectCategory: (label: string) => void;
}

export default function QuickChips({ onSelectCategory }: QuickChipsProps) {
  return (
    <div className="flex w-full items-center gap-2 overflow-x-auto no-scrollbar py-1">
      {CHIPS.map((chip) => (
        <button
          key={chip.id}
          type="button"
          onClick={() => onSelectCategory(chip.label)}
          className="flex flex-shrink-0 items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 px-4 py-2 text-xs font-semibold text-gray-700 dark:text-gray-300 shadow-sm hover:border-gray-300 dark:hover:border-gray-700 active:scale-95 transition-all btn-press"
        >
          <span className="text-sm">{chip.emoji}</span>
          <span>{chip.label}</span>
        </button>
      ))}
    </div>
  );
}