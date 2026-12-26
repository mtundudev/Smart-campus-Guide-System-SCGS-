import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { cn } from "@/utils/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  icon?: LucideIcon;
  /** "auth" matches the login reference: taller, rounded-xl, primary icons. */
  variant?: "default" | "auth";
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, id, className, type, icon: Icon, variant = "default", ...props },
  ref,
) {
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const inputId = id ?? props.name;
  const isPassword = type === "password";
  const isAuth = variant === "auth";
  const effectiveType = isPassword && showPassword ? "text" : type;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon
            className={cn(
              "pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2",
              isAuth ? "left-4 text-primary" : "left-3.5 text-slate-400",
            )}
            aria-hidden="true"
          />
        )}
        <input
          ref={ref}
          id={inputId}
          type={effectiveType}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          className={cn(
            isAuth
              ? "h-[54px] w-full rounded-xl border bg-white px-4 text-[15.5px] text-slate-900 placeholder:text-slate-500"
              : "h-12 w-full rounded-lg border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400",
            isAuth
              ? "focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
              : "focus:border-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-50",
            isPassword && (isAuth ? "pr-12" : "pr-11"),
            Icon && (isAuth ? "pl-12" : "pl-11"),
            error
              ? "border-red-400 focus:border-red-500 focus:ring-red-50"
              : isAuth
                ? "border-slate-200"
                : "border-slate-300",
            className,
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
            onClick={() => setShowPassword((v) => !v)}
            className={cn(
              "absolute inset-y-0 flex items-center transition",
              isAuth
                ? "right-3 px-1 text-primary hover:text-primary-hover"
                : "right-2 px-1.5 text-slate-400 hover:text-slate-700",
            )}
          >
            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-sm text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
