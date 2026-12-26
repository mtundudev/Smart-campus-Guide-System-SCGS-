import { useTranslation } from "react-i18next";
import { Dropdown } from "@/components/ui/Dropdown";
import { changeLanguage, SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/i18n";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const current = i18n.language === "sw" ? "sw" : "en";

  return (
    <div className="w-auto">
      <Dropdown
        id="language-switcher"
        ariaLabel={t("preferences.language")}
        options={SUPPORTED_LANGUAGES.map((l) => ({ value: l.code, label: l.code.toUpperCase() }))}
        value={current}
        onChange={(value) => changeLanguage(value as SupportedLanguage)}
      />
    </div>
  );
}
