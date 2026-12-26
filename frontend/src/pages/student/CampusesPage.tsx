import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Building2, MapPin } from "lucide-react";
import * as campusService from "@/services/campus.service";
import { badgeStyle, NAV_COLORS } from "@/styles/palette";
import { RequestMembershipForm } from "@/features/campus/RequestMembershipForm";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

const STATUS_COLORS: Record<string, string> = {
  APPROVED: NAV_COLORS.success,
  PENDING: NAV_COLORS.warning,
  REJECTED: NAV_COLORS.destination,
  SUSPENDED: NAV_COLORS.secondaryText,
};

export function CampusesPage() {
  const { t } = useTranslation();
  const universitiesQuery = useQuery({ queryKey: ["universities"], queryFn: campusService.listUniversities });
  const campusesQuery = useQuery({ queryKey: ["campuses"], queryFn: () => campusService.listCampuses() });
  const membershipsQuery = useQuery({ queryKey: ["memberships"], queryFn: campusService.listMyMemberships, retry: false });

  if (universitiesQuery.isPending || campusesQuery.isPending) return <LoadingState message={t("campuses.loading")} />;
  const loadError = universitiesQuery.error ?? campusesQuery.error;
  if (loadError) {
    return (
      <ErrorState
        message={loadError instanceof Error ? loadError.message : t("campuses.loadError")}
        onRetry={() => {
          void universitiesQuery.refetch();
          void campusesQuery.refetch();
        }}
      />
    );
  }

  const universities = universitiesQuery.data ?? [];
  const campuses = campusesQuery.data ?? [];
  const membershipByCampus = new Map((membershipsQuery.data ?? []).map((m) => [m.campus_id, m]));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-2xl font-bold text-foreground">{t("campuses.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("campuses.subtitle")}</p>
      </div>

      {campuses.length === 0 ? (
        <EmptyState title={t("campuses.noCampusesTitle")} description={t("campuses.noCampusesText")} />
      ) : (
        universities.map((university) => {
          const uniCampuses = campuses.filter((c) => c.university_id === university.id);
          if (uniCampuses.length === 0) return null;
          return (
            <section key={university.id} className="space-y-3">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-foreground">
                <Building2 className="h-5 w-5 text-accent" />
                {university.name}
                <span className="text-sm font-medium text-slate-500">
                  ({university.short_name} · {university.country})
                </span>
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {uniCampuses.map((campus) => {
                  const membership = membershipByCampus.get(campus.id);
                  return (
                    <Card key={campus.id} title={campus.name} description={campus.address ?? undefined}>
                      {campus.description && <p className="mb-3 text-sm text-slate-600">{campus.description}</p>}
                      {campus.latitude != null && campus.longitude != null && (
                        <p className="mb-3 flex items-center gap-1.5 text-sm text-slate-500">
                          <MapPin className="h-4 w-4" /> {campus.latitude.toFixed(4)}, {campus.longitude.toFixed(4)}
                        </p>
                      )}
                      {membership ? (
                        <p className="flex items-center gap-2 text-sm">
                          <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={badgeStyle(STATUS_COLORS[membership.status] ?? NAV_COLORS.secondaryText)}>
                            {t(`status.${membership.role}`, { defaultValue: membership.role })} · {t(`status.${membership.status}`, { defaultValue: membership.status })}
                          </span>
                          {membership.status === "PENDING" && <span className="text-slate-500">{t("campuses.waitingApproval")}</span>}
                        </p>
                      ) : (
                        <RequestMembershipForm campusId={campus.id} />
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
