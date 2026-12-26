import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-secondary px-4 text-center text-on-navy">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent">
        <Compass className="h-6 w-6" />
      </span>
      <h1 className="font-heading text-3xl font-bold">{t("notFound.title")}</h1>
      <p className="mt-2 max-w-sm text-sm text-on-navy/70">{t("notFound.text")}</p>
      <Link to="/" className="mt-6">
        <Button variant="secondary" size="lg">
          {t("notFound.backHome")}
        </Button>
      </Link>
    </main>
  );
}
