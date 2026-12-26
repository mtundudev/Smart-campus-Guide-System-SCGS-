import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import * as authService from "@/services/auth.service";
import { ApiError } from "@/services/api";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [sentDetail, setSentDetail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const detail = await authService.requestPasswordReset(email.trim());
      setSentDetail(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.requestFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={t("auth.forgotTitle")}
      description={t("auth.forgotSubtitle")}
      footer={
        <p className="mt-5 text-center text-sm text-slate-600">
          {t("auth.rememberedPassword")}{" "}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            {t("auth.signIn")}
          </Link>
        </p>
      }
    >
      {sentDetail ? (
        <div className="space-y-4">
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
            {sentDetail}
          </p>
          <p className="text-sm text-slate-600">{t("auth.resetLinkSentNote")}</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {error}
            </p>
          )}
          <Input label={t("auth.email")} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.ac.tz" />
          <Button type="submit" size="lg" className="w-full" disabled={busy || !email.trim()}>
            {busy ? t("auth.sendingResetLink") : t("auth.sendResetLink")}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
