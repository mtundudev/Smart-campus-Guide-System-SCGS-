import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/utils/cn";

export interface DropdownOption {
  value: string;
  label: string;
}

export interface DropdownProps {
  label?: string;
  ariaLabel?: string;
  variant?: "boxed" | "ghost";
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
}

/** Accessible single-select dropdown (button + listbox). */
export function Dropdown({ label, ariaLabel, variant = "boxed", options, value, onChange, placeholder, id }: DropdownProps) {
  const { t } = useTranslation();
  const effectivePlaceholder = placeholder ?? t("common.selectPlaceholder");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div ref={rootRef} className="relative w-full">
      {label && (
        <span id={`${id}-label`} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
        </span>
      )}
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-labelledby={label ? `${id}-label ${id}-value` : undefined}
        onClick={() => setOpen((v) => !v)}
        className={
          variant === "ghost"
            ? "flex h-11 items-center gap-1 rounded-lg px-2 text-sm font-bold text-foreground transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-accent"
            : "flex h-11 w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-50"
        }
      >
        <span id={`${id}-value`} className={selected ? "" : "text-slate-400"}>
          {selected?.label ?? effectivePlaceholder}
        </span>
        <ChevronDown className={cn("h-4 w-4 text-slate-500 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-60 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                className="flex w-full items-center justify-between px-3.5 py-2 text-left text-sm text-slate-700 hover:bg-primary/10"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
                {option.value === value && <Check className="h-4 w-4 text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
