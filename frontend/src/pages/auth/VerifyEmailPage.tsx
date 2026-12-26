import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import * as authService from "@/services/auth.service";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/ui/states";

type VerifyState = "verifying" | "ok" | "error";

export function VerifyEmailPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<VerifyState>("verifying");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setState("error");
      setMessage(t("auth.verifyMissingToken"));
      return;
    }
    authService
      .verifyEmail(token)
      .then((detail) => {
        if (cancelled) return;
        setState("ok");
        setMessage(detail);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setState("error");
        setMessage(e instanceof Error ? e.message : t("auth.verifyFailed"));
      });
    return () => {
      cancelled = true;
    };
  }, [token, t]);

  return (
    <AuthShell title={t("auth.verifyTitle")}>
      {state === "verifying" && <LoadingState message={t("auth.verifyingEmail")} />}
      {state === "ok" && (
        <div className="space-y-4">
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
            {message || t("auth.verifyOkDefault")}
          </p>
          <p className="text-sm text-slate-600">{t("auth.verifyOkNote")}</p>
          <Link to="/login">
            <Button variant="secondary" className="w-full">
              {t("auth.goToSignIn")}
            </Button>
          </Link>
        </div>
      )}
      {state === "error" && (
        <div className="space-y-4">
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {message}
          </p>
          <p className="text-sm text-slate-600">{t("auth.verifyErrorNote")}</p>
          <div className="flex gap-2">
            <Link to="/login" className="flex-1">
              <Button variant="outline" className="w-full">
                {t("auth.signInLink")}
              </Button>
            </Link>
            <Link to="/dashboard" className="flex-1">
              <Button variant="secondary" className="w-full">
                {t("auth.dashboardLink")}
              </Button>
            </Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
