import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Route as RouteIcon, Search, Star } from "lucide-react";
import * as campusService from "@/services/campus.service";
import * as dashboardService from "@/services/dashboard.service";
import * as searchService from "@/services/search.service";
import { useAuth } from "@/contexts/AuthContext";
import { badgeStyle, NAV_COLORS } from "@/styles/palette";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/utils/cn";

const CLASSIFICATION_COLORS: Record<string, string> = {
  PUBLIC: NAV_COLORS.success,
  STUDENT_STAFF: NAV_COLORS.currentLocation,
  STAFF_ONLY: NAV_COLORS.warning,
  RESTRICTED: NAV_COLORS.restricted,
};

export function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [favError, setFavError] = useState<string | null>(null);
  const { user } = useAuth();
  const favoritesQuery = useQuery({ queryKey: ["favorites"], queryFn: dashboardService.listFavorites, enabled: user !== null, retry: false });
  const favoriteRoomIds = new Set((favoritesQuery.data ?? []).map((f) => f.room_id));
  const addFavoriteMutation = useMutation({
    mutationFn: (roomId: number) => dashboardService.addFavorite(roomId),
    onSuccess: () => {
      setFavError(null);
      void queryClient.invalidateQueries({ queryKey: ["favorites"] });
    },
    onError: (e) => setFavError(e instanceof Error ? e.message : t("search.saveFailed")),
  });
  const [campusId, setCampusId] = useState<string>("");
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [submitted, setSubmitted] = useState<string>(() => searchParams.get("q") ?? "");

  const campusesQuery = useQuery({ queryKey: ["campuses"], queryFn: () => campusService.listCampuses() });
  const effectiveCampusId = campusId || (campusesQuery.data?.[0] ? String(campusesQuery.data[0].id) : "");

  const searchQuery = useQuery({
    queryKey: ["search", effectiveCampusId, submitted],
    queryFn: () => searchService.searchRooms(Number(effectiveCampusId), { q: submitted }),
    enabled: effectiveCampusId !== "" && submitted.trim().length > 0,
    retry: false,
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(query.trim());
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-2xl font-bold text-foreground">{t("search.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("search.subtitle")}</p>
      </div>

      <Card>
        <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
          <Input label={t("search.label")} name="q" placeholder={t("search.placeholder")} value={query} onChange={(e) => setQuery(e.target.value)} />
          <Dropdown
            id="campus"
            label={t("search.campusLabel")}
            options={(campusesQuery.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            value={effectiveCampusId}
            onChange={(v) => {
              setCampusId(v);
              setSubmitted("");
            }}
            placeholder={t("search.selectCampus")}
          />
          <Button type="submit" variant="secondary" className="self-end" disabled={!query.trim()}>
            <Search className="h-4 w-4" /> {t("search.searchButton")}
          </Button>
        </form>
      </Card>

      {searchQuery.isPending && submitted && <LoadingState message={t("search.searching")} />}
      {searchQuery.isError && (
        <ErrorState
          message={searchQuery.error instanceof Error ? searchQuery.error.message : t("errors.requestFailed")}
          onRetry={() => void searchQuery.refetch()}
        />
      )}
      {favError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {favError}
        </p>
      )}
      {searchQuery.isSuccess && submitted && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            {t("search.resultsCount", { count: searchQuery.data.total, q: submitted })}
          </p>
          {searchQuery.data.items.length === 0 ? (
            <EmptyState title={t("search.noResultsTitle")} description={t("search.noResultsText")} />
          ) : (
            searchQuery.data.items.map((item) => (
              <Card key={item.room_id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-heading font-semibold text-slate-900">{item.room_name}</h3>
                    <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm">
                      {item.building_name && (
                        <div><dt className="inline font-medium text-slate-500">{t("search.buildingLabel")}: </dt><dd className="inline text-slate-800">{item.building_name}</dd></div>
                      )}
                      {item.floor_name && (
                        <div><dt className="inline font-medium text-slate-500">{t("search.floorLabel")}: </dt><dd className="inline text-slate-800">{item.floor_name}</dd></div>
                      )}
                      <div><dt className="inline font-medium text-slate-500">{t("search.roomLabel")}: </dt><dd className="inline text-slate-800">{item.room_name} ({item.room_number})</dd></div>
                      <div><dt className="inline font-medium text-slate-500">{t("search.typeLabel")}: </dt><dd className="inline text-slate-800">{item.room_type}</dd></div>
                    </dl>
                  </div>
                  <span className="flex items-center gap-2">
                    <span
                      className="rounded-full px-2.5 py-1 text-xs font-bold"
                      style={
                        item.access_classification === "RESTRICTED"
                          ? { backgroundColor: NAV_COLORS.restricted, color: NAV_COLORS.surfaceLight }
                          : badgeStyle(CLASSIFICATION_COLORS[item.access_classification] ?? NAV_COLORS.secondaryText)
                      }
                    >
                      {t(`status.${item.access_classification}`, { defaultValue: item.access_classification })}
                    </span>
                    {user && (
                    <button
                      type="button"
                      disabled={favoriteRoomIds.has(item.room_id) || addFavoriteMutation.isPending}
                      onClick={() => addFavoriteMutation.mutate(item.room_id)}
                      className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 transition hover:bg-amber-100 disabled:opacity-60"
                    >
                      <Star className={cn("h-3.5 w-3.5", favoriteRoomIds.has(item.room_id) && "fill-amber-400 text-amber-400")} />
                      {favoriteRoomIds.has(item.room_id) ? t("search.saved") : t("search.save")}
                    </button>
                    )}
                    <button
                      type="button"
                      disabled={!item.building_id}
                      onClick={() =>
                        navigate(
                          `/map?campusId=${effectiveCampusId}&buildingId=${item.building_id ?? ""}&roomId=${item.room_id}`,
                        )
                      }
                      className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-on-primary transition hover:bg-primary-hover disabled:opacity-50"
                    >
                      <RouteIcon className="h-3.5 w-3.5" />
                      {t("dashboard.getDirections")}
                    </button>
                  </span>
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
