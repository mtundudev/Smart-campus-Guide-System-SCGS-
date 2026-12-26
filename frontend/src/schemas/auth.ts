import { z } from "zod";
import i18n from "@/i18n";

/** Schema factories read i18n.t at call time so messages follow the active language. */

export function buildLoginSchema() {
  return z.object({
    email: z.string().email(i18n.t("validation.invalidEmail")),
    password: z.string().min(1, i18n.t("validation.passwordRequired")),
  });
}

export function buildRegisterSchema() {
  return z
    .object({
      full_name: z.string().trim().min(1, i18n.t("validation.fullNameRequired")).max(120),
      email: z.string().email(i18n.t("validation.invalidEmail")),
      password: z.string().min(8, i18n.t("validation.passwordMin")).max(72),
      confirm_password: z.string().min(1, i18n.t("validation.confirmRequired")),
      role: z.enum(["STUDENT", "STAFF", "VISITOR"]),
    })
    .refine((data) => data.password === data.confirm_password, {
      message: i18n.t("validation.passwordsMatch"),
      path: ["confirm_password"],
    });
}

export function buildResetPasswordSchema() {
  return z
    .object({
      new_password: z.string().min(8, i18n.t("validation.passwordMin")).max(72),
      confirm_password: z.string().min(1, i18n.t("validation.confirmNewRequired")),
    })
    .refine((data) => data.new_password === data.confirm_password, {
      message: i18n.t("validation.passwordsMatch"),
      path: ["confirm_password"],
    });
}

export type LoginFormValues = z.infer<ReturnType<typeof buildLoginSchema>>;
export type RegisterFormValues = z.infer<ReturnType<typeof buildRegisterSchema>>;
export type ResetPasswordFormValues = z.infer<ReturnType<typeof buildResetPasswordSchema>>;
