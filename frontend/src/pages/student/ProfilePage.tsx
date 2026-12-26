import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ShieldAlert } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme, type ThemeMode } from "@/contexts/ThemeContext";
import * as authService from "@/services/auth.service";
import * as profileService from "@/services/profile.service";
import { MailCheck } from "lucide-react";
import { ApiError } from "@/services/api";
import { buildChangePasswordSchema, buildProfileSchema, type ChangePasswordFormValues, type ProfileFormValues } from "@/schemas/profile";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { ErrorState, LoadingState } from "@/components/ui/states";

const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

export function ProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);

  const userQuery = useQuery({ queryKey: ["auth", "me"], queryFn: authService.fetchCurrentUser });
  const user = userQuery.data;

  const profileForm = useForm<ProfileFormValues>({ resolver: zodResolver(buildProfileSchema()) });
  const passwordForm = useForm<ChangePasswordFormValues>({ resolver: zodResolver(buildChangePasswordSchema()) });

  useEffect(() => {
    if (user) profileForm.reset({ full_name: user.full_name, email: user.email });
  }, [user, profileForm]);

  function refreshMe() {
    return queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
  }

  const profileMutation = useMutation({
    mutationFn: (values: ProfileFormValues) => profileService.updateProfile(values),
    onSuccess: () => {
      setError(null);
      setNotice(t("profile.profileUpdated"));
      void refreshMe();
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : t("profile.updateFailed")),
  });

  const passwordMutation = useMutation({
    mutationFn: (values: ChangePasswordFormValues) =>
      profileService.changePassword({ current_password: values.current_password, new_password: values.new_password }),
    onSuccess: () => {
      setError(null);
      setNotice(t("profile.passwordChanged"));
      passwordForm.reset();
      void refreshMe();
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : t("profile.passwordChangeFailed")),
  });

  const pictureMutation = useMutation({
    mutationFn: (file: File) => profileService.uploadProfilePicture(file),
    onSuccess: () => {
      setError(null);
      setNotice(t("profile.pictureUpdated"));
      void refreshMe();
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : t("profile.pictureFailed")),
  });

  const deleteMutation = useMutation({
    mutationFn: profileService.deleteMyAccount,
    onSuccess: async () => {
      await logout();
      navigate("/", { replace: true });
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : t("profile.deleteFailed")),
  });

  function onPictureChosen(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError(t("profile.badImageType"));
      return;
    }
    if (file.size > MAX_PICTURE_BYTES) {
      setError(t("profile.imageTooLarge"));
      return;
    }
    pictureMutation.mutate(file);
  }

  if (userQuery.isPending) return <LoadingState message={t("profile.loadingProfile")} />;
  if (userQuery.isError || !user) {
    return (
      <ErrorState
        message={userQuery.error instanceof Error ? userQuery.error.message : t("profile.loadError")}
        onRetry={() => void userQuery.refetch()}
      />
    );
  }

  const pictureUrl = profileService.profilePictureUrl(user.profile_picture);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-bold text-foreground">{t("profile.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("profile.subtitle")}</p>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
          {notice}
        </p>
      )}

      <Card title={t("nav.profile")} description={t("profile.profileCardDesc", { role: t(`status.${user.role}`, { defaultValue: user.role }), superSuffix: user.is_super_admin ? t("profile.superSuffix") : "", date: new Date(user.created_at).toLocaleDateString() })}>
        <div className="mb-4 flex items-center gap-4">
          {pictureUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pictureUrl} alt="Profile" className="h-16 w-16 rounded-full object-cover" />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 font-heading text-xl font-bold text-foreground" aria-hidden="true">
              {user.full_name.charAt(0).toUpperCase()}
            </span>
          )}
          <div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onPictureChosen(e.target.files?.[0])} />
            <Button variant="outline" size="sm" disabled={pictureMutation.isPending} onClick={() => fileRef.current?.click()}>
              <Camera className="h-4 w-4" /> {pictureMutation.isPending ? t("profile.uploadingPicture") : t("profile.changePicture")}
            </Button>
            <p className="mt-1.5 text-xs text-slate-500">{t("profile.pictureHint")}</p>
          </div>
        </div>
        {!user.email_verified_at && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
            <span>{t("profile.emailNotVerified")}</span>
            <Button
              size="sm"
              variant="outline"
              disabled={resendBusy}
              onClick={async () => {
                setResendBusy(true);
                setError(null);
                try {
                  const detail = await authService.resendVerification();
                  setNotice(detail);
                } catch (e) {
                  setError(e instanceof ApiError ? e.message : t("profile.verificationSendFailed"));
                } finally {
                  setResendBusy(false);
                }
              }}
            >
              <MailCheck className="h-4 w-4" /> {resendBusy ? t("profile.sendingVerification") : t("profile.resendVerification")}
            </Button>
          </div>
        )}
        <form
          className="grid gap-3 md:grid-cols-2"
          onSubmit={profileForm.handleSubmit((values) => profileMutation.mutate(values))}
          noValidate
        >
          <Input label={t("profile.fullName")} autoComplete="name" error={profileForm.formState.errors.full_name?.message} {...profileForm.register("full_name")} />
          <Input label={t("profile.email")} type="email" autoComplete="email" error={profileForm.formState.errors.email?.message} {...profileForm.register("email")} />
          <Button type="submit" variant="secondary" className="md:col-span-2" disabled={profileMutation.isPending}>
            {profileMutation.isPending ? t("profile.savingProfile") : t("profile.saveProfile")}
          </Button>
        </form>
      </Card>

      <Card title={t("profile.changePasswordTitle")}>
        <form
          className="grid gap-3 md:grid-cols-2"
          onSubmit={passwordForm.handleSubmit((values) => passwordMutation.mutate(values))}
          noValidate
        >
          <Input label={t("profile.currentPassword")} type="password" autoComplete="current-password" error={passwordForm.formState.errors.current_password?.message} {...passwordForm.register("current_password")} />
          <span />
          <Input label={t("profile.newPassword")} type="password" autoComplete="new-password" error={passwordForm.formState.errors.new_password?.message} {...passwordForm.register("new_password")} />
          <Input label={t("profile.confirmNewPassword")} type="password" autoComplete="new-password" error={passwordForm.formState.errors.confirm_password?.message} {...passwordForm.register("confirm_password")} />
          <Button type="submit" variant="secondary" className="md:col-span-2" disabled={passwordMutation.isPending}>
            {passwordMutation.isPending ? t("profile.changingPassword") : t("profile.changePassword")}
          </Button>
        </form>
      </Card>

      <Card id="appearance" className="scroll-mt-24" title={t("profile.appearanceTitle")} description={t("profile.appearanceDesc")}>
        <div className="space-y-2" role="radiogroup" aria-label={t("profile.appearanceTitle")}>
          {([
            { mode: "light", label: t("profile.themeBlueLight") },
            { mode: "dark", label: t("profile.themeBlueDark") },
            { mode: "system", label: t("profile.themeSystem") },
          ] as { mode: ThemeMode; label: string }[]).map((option) => (
            <label
              key={option.mode}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-3.5 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"
            >
              <input
                type="radio"
                name="theme-mode"
                checked={themeMode === option.mode}
                onChange={() => setThemeMode(option.mode)}
                className="h-4 w-4 accent-primary"
              />
              <span className="font-medium">{option.label}</span>
              {option.mode === themeMode && <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">✓</span>}
            </label>
          ))}
        </div>
      </Card>

      <Card title={t("profile.dangerTitle")} className="border-red-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-start gap-2 text-sm text-slate-600">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
            {t("profile.dangerText")}
          </p>
          <Button variant="danger" size="sm" onClick={() => setConfirmDeleteOpen(true)}>
            {t("profile.deleteAccount")}
          </Button>
        </div>
      </Card>

      <Modal open={confirmDeleteOpen} onClose={() => setConfirmDeleteOpen(false)} title={t("profile.deleteConfirmTitle")}>
        <p className="text-sm leading-relaxed text-slate-600">
          {t("profile.deleteConfirmText", { email: user.email })}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate()}>
            {deleteMutation.isPending ? t("profile.deleting") : t("profile.deleteYes")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
