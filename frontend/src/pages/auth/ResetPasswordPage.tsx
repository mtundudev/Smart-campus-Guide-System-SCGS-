import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { buildResetPasswordSchema, type ResetPasswordFormValues } from "@/schemas/auth";
import * as authService from "@/services/auth.service";
import { ApiError } from "@/services/api";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({ resolver: zodResolver(buildResetPasswordSchema()) });

  async function onSubmit(values: ResetPasswordFormValues) {
    setServerError(null);
    try {
      await authService.resetPassword(token, values.new_password, values.confirm_password);
      navigate("/login?reset=1", { replace: true });
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : t("auth.resetFailed"));
    }
  }

  return (
    <AuthShell title={t("auth.resetTitle")} description={t("auth.resetSubtitle")}>
      {!token ? (
        <div className="space-y-4">
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {t("auth.missingResetToken")}
          </p>
          <Link to="/forgot-password">
            <Button variant="secondary" className="w-full">
              {t("auth.requestNewLink")}
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {serverError}
            </p>
          )}
          <Input label={t("auth.newPassword")} type="password" autoComplete="new-password" placeholder={t("validation.passwordMin")} error={errors.new_password?.message} {...register("new_password")} />
          <Input label={t("auth.confirmNewPassword")} type="password" autoComplete="new-password" placeholder={t("auth.confirmPasswordPlaceholder")} error={errors.confirm_password?.message} {...register("confirm_password")} />
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t("auth.updatingPassword") : t("auth.setNewPassword")}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
