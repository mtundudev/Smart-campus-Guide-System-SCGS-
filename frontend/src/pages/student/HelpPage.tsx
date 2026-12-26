import { useTranslation } from "react-i18next";
import { LifeBuoy } from "lucide-react";
import { Card } from "@/components/ui/Card";

export function HelpPage() {
  const { t } = useTranslation();
  const faqs = [
    { q: t("help.q1"), a: t("help.a1") },
    { q: t("help.q2"), a: t("help.a2") },
    { q: t("help.q3"), a: t("help.a3") },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <LifeBuoy className="h-6 w-6" />
        </span>
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">{t("help.title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("help.subtitle")}</p>
        </div>
      </div>
      {faqs.map((faq) => (
        <Card key={faq.q} title={faq.q}>
          <p className="text-sm leading-relaxed text-slate-600">{faq.a}</p>
        </Card>
      ))}
    </div>
  );
}
