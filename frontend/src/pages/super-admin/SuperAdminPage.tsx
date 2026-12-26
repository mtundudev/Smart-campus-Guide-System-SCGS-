import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Crown } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import * as campusService from "@/services/campus.service";
import * as dashboardService from "@/services/dashboard.service";
import { ApiError } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dropdown } from "@/components/ui/Dropdown";
import { Input } from "@/components/ui/Input";
import { ErrorState, LoadingState } from "@/components/ui/states";

export function SuperAdminPage() {
  const { t } = useTranslation();
  const { user, isLoading } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uniForm, setUniForm] = useState({ name: "", short_name: "", country: "Tanzania", region: "", website: "" });
  const [campusForm, setCampusForm] = useState<{ university_id: string; name: string; address: string }>({ university_id: "", name: "", address: "" });
  const [adminForm, setAdminForm] = useState<{ campus_id: string; full_name: string; email: string; password: string }>({ campus_id: "", full_name: "", email: "", password: "" });

  const isSuper = !!user?.is_super_admin || user?.role === "ADMIN";

  const statsQuery = useQuery({ queryKey: ["platform-stats"], queryFn: dashboardService.getPlatformStats, enabled: isSuper, retry: false });
  const universitiesQuery = useQuery({ queryKey: ["universities"], queryFn: campusService.listUniversities, enabled: isSuper, retry: false });
  const campusesQuery = useQuery({ queryKey: ["campuses"], queryFn: () => campusService.listCampuses(), enabled: isSuper, retry: false });

  const universities = universitiesQuery.data ?? [];
  const campuses = campusesQuery.data ?? [];
  const effectiveUniversityId = campusForm.university_id || (universities[0] ? String(universities[0].id) : "");
  const effectiveCampusId = adminForm.campus_id || (campuses[0] ? String(campuses[0].id) : "");

  async function submit(e: FormEvent, fn: () => Promise<unknown>, msg: string) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await queryClient.invalidateQueries();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("superAdmin.actionFailed"));
    }
  }

  if (isLoading) return <LoadingState message={t("campusAdmin.checkingPermissions")} />;
  if (user && !isSuper) return <Navigate to="/dashboard" replace />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-secondary p-5 text-on-navy shadow-sm">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-on-accent">
          <Crown className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-2xl font-bold">{t("superAdmin.title")}</h1>
          <p className="mt-0.5 text-sm text-on-navy/80">{t("superAdmin.subtitle")}</p>
        </div>
        <span className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-on-primary">{t("superAdmin.ownerBadge")}</span>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">{notice}</p>}

      {statsQuery.isPending && isSuper ? (
        <LoadingState message={t("superAdmin.statsLoading")} />
      ) : statsQuery.isError ? (
        <ErrorState message={statsQuery.error instanceof Error ? statsQuery.error.message : t("superAdmin.statsLoadError")} onRetry={() => void statsQuery.refetch()} />
      ) : statsQuery.data ? (
        <div className="grid grid-cols-3 gap-3 md:grid-cols-6">
          {Object.entries(statsQuery.data).map(([key, value]) => (
            <Card key={key} className="border-t-4 border-t-primary text-center">
              <p className="font-heading text-xl font-bold text-foreground">{value}</p>
              <p className="text-[11px] font-bold uppercase text-slate-500">{key}</p>
            </Card>
          ))}
        </div>
      ) : null}

      <Card title={t("superAdmin.universityTitle")}>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => void submit(e, () => campusService.createUniversity(uniForm), t("superAdmin.universityCreated"))}>
          <Input label={t("superAdmin.name")} required value={uniForm.name} onChange={(e) => setUniForm({ ...uniForm, name: e.target.value })} />
          <Input label={t("superAdmin.shortName")} required value={uniForm.short_name} onChange={(e) => setUniForm({ ...uniForm, short_name: e.target.value })} />
          <Input label={t("superAdmin.country")} required value={uniForm.country} onChange={(e) => setUniForm({ ...uniForm, country: e.target.value })} />
          <Input label={t("superAdmin.regionOpt")} value={uniForm.region} onChange={(e) => setUniForm({ ...uniForm, region: e.target.value })} />
          <Button type="submit" variant="secondary" className="md:col-span-2">{t("superAdmin.createUniversity")}</Button>
        </form>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3 font-bold">{t("superAdmin.shortName")}</th>
                <th className="py-2 pr-3 font-bold">{t("superAdmin.name")}</th>
                <th className="py-2 font-bold">{t("common.status")}</th>
              </tr>
            </thead>
            <tbody>
              {universities.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 pr-3 font-semibold">{u.short_name}</td>
                  <td className="py-2.5 pr-3">{u.name}</td>
                  <td className="py-2.5">{u.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={t("superAdmin.campusTitle")}>
        <form
          className="grid gap-3 md:grid-cols-2"
          onSubmit={(e) =>
            void submit(
              e,
              () => campusService.createCampus({ university_id: Number(effectiveUniversityId), name: campusForm.name, address: campusForm.address || undefined }),
              t("superAdmin.campusCreated"),
            )
          }
        >
          <Dropdown
            id="new-campus-university"
            label={t("superAdmin.universityLabel")}
            options={universities.map((u) => ({ value: String(u.id), label: `${u.short_name} — ${u.name}` }))}
            value={effectiveUniversityId}
            onChange={(v) => setCampusForm({ ...campusForm, university_id: v })}
            placeholder={t("superAdmin.selectUniversity")}
          />
          <Input label={t("superAdmin.campusName")} required value={campusForm.name} onChange={(e) => setCampusForm({ ...campusForm, name: e.target.value })} />
          <Input label={t("superAdmin.addressOpt")} value={campusForm.address} onChange={(e) => setCampusForm({ ...campusForm, address: e.target.value })} className="md:col-span-2" />
          <Button type="submit" variant="secondary" className="md:col-span-2">{t("superAdmin.createCampus")}</Button>
        </form>
      </Card>

      <Card title={t("superAdmin.adminTitle")} description={t("superAdmin.adminDesc")}>
        <form
          className="grid gap-3 md:grid-cols-2"
          onSubmit={(e) =>
            void submit(
              e,
              () =>
                campusService.createCampusAdmin({
                  campus_id: Number(effectiveCampusId),
                  full_name: adminForm.full_name,
                  email: adminForm.email,
                  password: adminForm.password,
                }),
              t("superAdmin.campusAdminCreated"),
            )
          }
        >
          <Dropdown
            id="new-admin-campus"
            label={t("superAdmin.campusLabel")}
            options={campuses.map((c) => ({ value: String(c.id), label: c.name }))}
            value={effectiveCampusId}
            onChange={(v) => setAdminForm({ ...adminForm, campus_id: v })}
            placeholder={t("superAdmin.selectCampus")}
          />
          <Input label={t("superAdmin.fullName")} required value={adminForm.full_name} onChange={(e) => setAdminForm({ ...adminForm, full_name: e.target.value })} />
          <Input label={t("superAdmin.email")} required type="email" value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} />
          <Input label={t("superAdmin.tempPassword")} required type="password" value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} />
          <Button type="submit" variant="secondary" className="md:col-span-2">{t("superAdmin.createCampusAdmin")}</Button>
        </form>
      </Card>
    </div>
  );
}
