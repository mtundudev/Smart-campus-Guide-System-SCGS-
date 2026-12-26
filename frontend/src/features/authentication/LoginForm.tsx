import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Check, Lock, Mail } from "lucide-react";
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
      <Input
        variant="auth"
        aria-label={t("auth.emailAddress")}
        type="email"
        autoComplete="email"
        icon={Mail}
        placeholder={t("auth.enterEmail")}
        error={errors.email?.message}
        {...register("email")}
      />
      <Input
        variant="auth"
        aria-label={t("auth.password")}
        type="password"
        autoComplete="current-password"
        icon={Lock}
        placeholder={t("auth.enterPassword")}
        error={errors.password?.message}
        {...register("password")}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
        <label className="flex cursor-pointer select-none items-center gap-2.5 text-sm font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border-2 border-primary bg-white text-[#ffffff] transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/30 peer-focus-visible:ring-offset-2"
          >
            {remember && <Check className="h-3 w-3" strokeWidth={3.5} />}
          </span>
          {t("auth.rememberMe")}
        </label>
        <Link to="/forgot-password" className="text-sm font-semibold text-primary hover:underline">
          {t("auth.forgotPassword")}
        </Link>
      </div>
      <Button
        type="submit"
        size="lg"
        className="w-full border-0 text-base font-bold hover:brightness-[1.03] disabled:opacity-70"
        style={{
          height: 54,
          borderRadius: 13,
          color: "#ffffff",
          background: "linear-gradient(90deg, #12b5ef 0%, #0b7de3 50%, #0b58d3 100%)",
          boxShadow: "0 12px 24px -12px rgba(11, 93, 215, 0.75)",
        }}
        disabled={isSubmitting}
      >
        <span className="inline-flex items-center justify-center gap-2">
          {isSubmitting ? t("auth.signingIn") : t("auth.signIn")}
          {!isSubmitting && <ArrowRight className="h-5 w-5" strokeWidth={2.25} />}
        </span>
      </Button>
    </form>
  );
}
