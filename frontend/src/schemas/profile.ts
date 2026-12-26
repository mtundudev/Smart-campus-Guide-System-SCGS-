import { z } from "zod";
import i18n from "@/i18n";

export function buildProfileSchema() {
  return z.object({
    full_name: z.string().trim().min(1, i18n.t("validation.fullNameRequired")).max(120),
    email: z.string().email(i18n.t("validation.invalidEmail")),
  });
}

export function buildChangePasswordSchema() {
  return z
    .object({
      current_password: z.string().min(1, i18n.t("validation.currentPasswordRequired")),
      new_password: z.string().min(8, i18n.t("validation.passwordMin")).max(72),
      confirm_password: z.string().min(1, i18n.t("validation.confirmNewRequired")),
    })
    .refine((data) => data.new_password === data.confirm_password, {
      message: i18n.t("validation.passwordsMatch"),
      path: ["confirm_password"],
    });
}

export type ProfileFormValues = z.infer<ReturnType<typeof buildProfileSchema>>;
export type ChangePasswordFormValues = z.infer<ReturnType<typeof buildChangePasswordSchema>>;
