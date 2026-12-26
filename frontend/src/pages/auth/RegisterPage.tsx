import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { RegisterForm } from "@/features/authentication/RegisterForm";
import { AuthShell } from "@/components/layout/AuthShell";

export function RegisterPage() {
  const { t } = useTranslation();
  return (
    <AuthShell
      align="center"
      panelTitle={t("registerPanel.title")}
      panelText={t("registerPanel.text")}
      title={t("auth.createAccountTitle")}
      description={t("auth.createAccountSubtitle")}
      footer={
        <p className="mt-5 text-center text-sm text-slate-600">
          {t("auth.alreadyHaveAccount")}{" "}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            {t("auth.signInLink")}
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
