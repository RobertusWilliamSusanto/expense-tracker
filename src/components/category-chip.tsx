"use client";

import { useRef, useEffect } from "react";
import { QuickChip } from "@/types/expense";

interface CategoryChipProps {
  chip: QuickChip;
  isSelected: boolean;
  onSelect: (chip: QuickChip) => void;
}

export default function CategoryChip({
  chip,
  isSelected,
  onSelect,
}: CategoryChipProps) {
  const chipRef = useRef<HTMLButtonElement>(null);

  // Auto-center ke tengah carousel saat chip dipilih
  useEffect(() => {
    if (isSelected && chipRef.current) {
      chipRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [isSelected]);

  return (
    <button
      ref={chipRef}
      type="button"
      role="tab"
      aria-selected={isSelected}
      onClick={() => onSelect(chip)}
      className={`
        snap-center flex-shrink-0 flex items-center gap-2 h-11 px-4 rounded-full text-xs font-bold
        transition-all duration-200 select-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500
        ${
          isSelected
            ? "bg-white text-gray-900 shadow-md scale-[1.02] border-2 border-white dark:bg-white dark:text-gray-900"
            : "bg-gray-800/80 text-gray-300 border border-gray-700/60 hover:bg-gray-700/80 hover:text-white"
        }
      `}
    >
      <span className="text-base leading-none">{chip.emoji}</span>
      <span className="whitespace-nowrap">{chip.label}</span>
    </button>
  );
}