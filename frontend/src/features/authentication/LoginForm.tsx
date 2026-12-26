import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Lock, Mail } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { buildLoginSchema, type LoginFormValues } from "@/schemas/auth";
import { ApiError } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export function LoginForm() {
  const { t } = useTranslation();
  const [remember, setRemember] = useState(true);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from ?? "/dashboard";
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(buildLoginSchema()) });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      await login(values, remember);
      navigate(fromPath, { replace: true });
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : t("errors.requestFailed"));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {serverError}
        </p>
      )}
      <Input label={t("auth.emailAddress")} type="email" autoComplete="email" icon={Mail} placeholder={t("auth.enterEmail")} error={errors.email?.message} {...register("email")} />
      <Input label={t("auth.password")} type="password" autoComplete="current-password" icon={Lock} placeholder={t("auth.enterPassword")} error={errors.password?.message} {...register("password")} />
      <div className="flex items-center justify-between">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-primary" />
          {t("auth.rememberMe")}
        </label>
        <Link to="/forgot-password" className="text-sm font-semibold text-primary hover:underline">
          {t("auth.forgotPassword")}
        </Link>
      </div>
      <Button type="submit" size="lg" className="w-full bg-gradient-to-r from-primary to-accent" disabled={isSubmitting}>
        <span className="flex w-full items-center justify-between px-1">
          <span>{isSubmitting ? t("auth.signingIn") : t("auth.signIn")}</span>
          {!isSubmitting && <ArrowRight className="h-5 w-5" />}
        </span>
      </Button>
    </form>
  );
}
