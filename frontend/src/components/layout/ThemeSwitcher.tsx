import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTheme, type ThemeMode } from "@/contexts/ThemeContext";
import { cn } from "@/utils/cn";

const OPTIONS: { mode: ThemeMode; icon: typeof Sun; labelKey: string }[] = [
  { mode: "light", icon: Sun, labelKey: "preferences.themeLight" },
  { mode: "dark", icon: Moon, labelKey: "preferences.themeDark" },
  { mode: "system", icon: Monitor, labelKey: "preferences.themeSystem" },
];

export function ThemeSwitcher() {
  const { t } = useTranslation();
  const { mode, setMode } = useTheme();

  return (
    <div className="flex items-center rounded-xl border border-slate-300 bg-white p-1" role="group" aria-label={t("preferences.theme")}>
      {OPTIONS.map(({ mode: optionMode, icon: Icon, labelKey }) => (
        <button
          key={optionMode}
          type="button"
          onClick={() => setMode(optionMode)}
          aria-label={t(labelKey)}
          aria-pressed={mode === optionMode}
          title={t(labelKey)}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            mode === optionMode ? "bg-primary text-on-primary" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
          )}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}
