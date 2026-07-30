"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import { QuickChip } from "@/types/expense";
import CategoryChip from "@/components/category-chip";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const CATEGORIES: QuickChip[] = [
  { id: "1", label: "Makan", emoji: "🍜" },
  { id: "2", label: "Kopi", emoji: "☕" },
  { id: "3", label: "Bensin", emoji: "⛽" },
  { id: "4", label: "Belanja", emoji: "🛒" },
  { id: "5", label: "Parkir", emoji: "🚗" },
  { id: "6", label: "Hiburan", emoji: "🎮" },
  { id: "7", label: "Kesehatan", emoji: "💊" },
  { id: "8", label: "Pendidikan", emoji: "📚" },
  { id: "9", label: "Transportasi", emoji: "✈️" },
  { id: "10", label: "Lainnya", emoji: "🎁" },
];

interface CategoryCarouselProps {
  selectedCategory: string;
  onSelectCategory: (categoryLabel: string) => void;
}

export default function CategoryCarousel({
  selectedCategory,
  onSelectCategory,
}: CategoryCarouselProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Is Dragging State (Support Drag dengan Mouse di Desktop)
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftPos, setScrollLeftPos] = useState(0);

  // Cek posisi scroll untuk menentukan visibilitas tombol & gradient fade
  const updateScrollState = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    // Toleransi 2px untuk pembulatan sub-pixel browser
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 2);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    updateScrollState();
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  // Handler Navigasi Tombol Panah
  const handleScroll = (direction: "left" | "right") => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const scrollAmount = el.clientWidth * 0.7; // Scroll 70% dari lebar container
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  // Handler Mouse Dragging untuk Desktop
  const handleMouseDown = (e: React.MouseEvent) => {
    const el = scrollContainerRef.current;
    if (!el) return;

    setIsMouseDown(true);
    setStartX(e.pageX - el.offsetLeft);
    setScrollLeftPos(el.scrollLeft);
  };

  const handleMouseLeaveOrUp = () => {
    setIsMouseDown(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDown) return;
    e.preventDefault();
    const el = scrollContainerRef.current;
    if (!el) return;

    const x = e.pageX - el.offsetLeft;
    const walk = (x - startX) * 1.5; // Kecepatan drag
    el.scrollLeft = scrollLeftPos - walk;
  };

  return (
    <div className="relative w-full group py-1">
      {/* Tombol Navigasi Kiri */}
      {canScrollLeft && (
        <button
          type="button"
          aria-label="Scroll Kategori Kiri"
          onClick={() => handleScroll("left")}
          className="absolute left-0 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-gray-900/90 text-white shadow-lg border border-gray-700/80 backdrop-blur-md transition-all hover:scale-110 active:scale-95"
        >
          <ChevronLeft className="h-4 w-4 stroke-[2.5]" />
        </button>
      )}

      {/* Tombol Navigasi Kanan */}
      {canScrollRight && (
        <button
          type="button"
          aria-label="Scroll Kategori Kanan"
          onClick={() => handleScroll("right")}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-gray-900/90 text-white shadow-lg border border-gray-700/80 backdrop-blur-md transition-all hover:scale-110 active:scale-95"
        >
          <ChevronRight className="h-4 w-4 stroke-[2.5]" />
        </button>
      )}

      {/* Fade Gradient Indicator Kanan & Kiri */}
      <div
        className={`pointer-events-none absolute left-0 top-0 bottom-0 w-8 z-10 bg-gradient-to-r from-[#0B0F17] to-transparent transition-opacity duration-300 ${
          canScrollLeft ? "opacity-100" : "opacity-0"
        }`}
      />
      <div
        className={`pointer-events-none absolute right-0 top-0 bottom-0 w-8 z-10 bg-gradient-to-l from-[#0B0F17] to-transparent transition-opacity duration-300 ${
          canScrollRight ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Track Scroll Carousel */}
      <div
        ref={scrollContainerRef}
        onMouseDown={handleMouseDown}
        onMouseLeave={handleMouseLeaveOrUp}
        onMouseUp={handleMouseLeaveOrUp}
        onMouseMove={handleMouseMove}
        className={`
          flex items-center gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1 px-1
          scroll-smooth touch-pan-x cursor-grab active:cursor-grabbing
        `}
        role="tablist"
        aria-label="Kategori Pengeluaran"
      >
        {CATEGORIES.map((chip) => (
          <CategoryChip
            key={chip.id}
            chip={chip}
            isSelected={selectedCategory === chip.label}
            onSelect={(selected) => onSelectCategory(selected.label)}
          />
        ))}
      </div>
    </div>
  );
}