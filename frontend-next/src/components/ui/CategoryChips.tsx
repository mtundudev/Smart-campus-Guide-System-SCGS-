"use client";

import type { BuildingCategory } from "@/types/campus";
import { CategoryIcon } from "@/lib/icons";

const CHIPS: { value: BuildingCategory; label: string }[] = [
  { value: "all", label: "Zote" },
  { value: "madarasa", label: "Madarasa" },
  { value: "ofisi", label: "Ofisi" },
  { value: "maabara", label: "Maabara" },
  { value: "maktaba", label: "Maktaba" },
  { value: "hostel", label: "Hostel" },
  { value: "chakula", label: "Chakula" },
  { value: "atm", label: "ATM" },
  { value: "michezo", label: "Michezo" },
  { value: "huduma", label: "Huduma" },
];

type Props = {
  value: BuildingCategory;
  onChange: (value: BuildingCategory) => void;
};

export default function CategoryChips({ value, onChange }: Props) {
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto py-1">
      {CHIPS.map((cat) => {
        const active = value === cat.value;
        return (
          <button
            key={cat.value}
            type="button"
            onClick={() => onChange(cat.value)}
            className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold shadow-card transition ${
              active
                ? "border-[#0B2545] bg-[#0B2545] text-white"
                : "border-slate-200/90 bg-white/95 text-[#0B2545] hover:bg-slate-50"
            }`}
          >
            {cat.value !== "all" && (
              <CategoryIcon
                category={cat.value}
                size={14}
                className={active ? "text-amber-300" : "text-[#0F2C59]"}
              />
            )}
            <span>{cat.label}</span>
          </button>
        );
      })}
    </div>
  );
}
