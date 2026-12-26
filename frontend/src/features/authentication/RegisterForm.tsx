import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Briefcase, GraduationCap, Lock, Mail, UserRound } from "lucide-react";
import { buildRegisterSchema, type RegisterFormValues } from "@/schemas/auth";
import * as authService from "@/services/auth.service";
import { ApiError } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/utils/cn";

export function RegisterForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(buildRegisterSchema()),
    defaultValues: { role: "STUDENT" },
  });

  const roleOptions = [
    { value: "STUDENT", label: t("status.STUDENT"), icon: GraduationCap },
    { value: "STAFF", label: t("status.STAFF"), icon: Briefcase },
    { value: "VISITOR", label: t("status.VISITOR"), icon: UserRound },
  ] as const;
  const selectedRole = watch("role");

  async function onSubmit(values: RegisterFormValues) {
    setServerError(null);
    try {
      await authService.register(values);
      navigate("/login?registered=1", { replace: true });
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
      <Input label={t("auth.fullName")} autoComplete="name" icon={UserRound} placeholder={t("auth.fullNamePlaceholder")} error={errors.full_name?.message} {...register("full_name")} />
      <Input label={t("auth.emailAddress")} type="email" autoComplete="email" icon={Mail} placeholder={t("auth.enterEmail")} error={errors.email?.message} {...register("email")} />
      <Input
        label={t("auth.password")}
        type="password"
        autoComplete="new-password"
        icon={Lock}
        placeholder={t("validation.passwordMin")}
        error={errors.password?.message}
        {...register("password")}
      />
      <Input
        label={t("auth.confirmPassword")}
        type="password"
        autoComplete="new-password"
        icon={Lock}
        placeholder={t("auth.confirmPasswordPlaceholder")}
        error={errors.confirm_password?.message}
        {...register("confirm_password")}
      />
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">{t("auth.roleLabel")}</span>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("auth.roleLabel")}>
          {roleOptions.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selectedRole === value}
              onClick={() => setValue("role", value, { shouldValidate: true })}
              className={cn(
                "flex h-10 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition-colors",
                selectedRole === value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-slate-300 bg-white text-slate-600 hover:border-slate-400",
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-slate-500">{t("auth.membershipNote")}</p>
      <Button type="submit" size="lg" className="w-full bg-gradient-to-r from-primary to-accent" disabled={isSubmitting}>
        {isSubmitting ? t("auth.creatingAccount") : t("auth.createAccount")}
      </Button>
    </form>
  );
}
