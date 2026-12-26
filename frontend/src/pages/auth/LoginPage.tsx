import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LoginForm } from "@/features/authentication/LoginForm";
import { AuthShell } from "@/components/layout/AuthShell";

export function LoginPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const justRegistered = params.get("registered") === "1";
  const justReset = params.get("reset") === "1";

  return (
    <AuthShell
      align="center"
      title={t("auth.welcomeBack")}
      description={t("auth.signInSubtitle")}
      footer={
        <div className="mt-6 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-600">
          {t("auth.noAccountYet")}{" "}
          <Link to="/register" className="font-semibold text-primary hover:underline">
            {t("auth.register")}
          </Link>
        </div>
      }
    >
      {justReset && (
        <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
          {t("auth.passwordUpdated")}
        </p>
      )}
      {justRegistered && (
        <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
          {t("auth.justRegistered")}
        </p>
      )}
      <LoginForm />
    </AuthShell>
  );
}
