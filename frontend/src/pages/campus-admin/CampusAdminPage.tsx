import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import { useTranslation } from "react-i18next";
import { Building2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import * as campusService from "@/services/campus.service";
import * as dashboardService from "@/services/dashboard.service";
import * as indoorService from "@/services/indoor.service";
import { ApiError } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dropdown } from "@/components/ui/Dropdown";
import { Input } from "@/components/ui/Input";
import { LoadingState } from "@/components/ui/states";
import type { CampusBuilding, Membership } from "@/types";
import type { CampusFloor } from "@/services/campus.service";
import type { NavigationNode } from "@/types";

const CLASSIFICATIONS = ["PUBLIC", "STUDENT_STAFF", "STAFF_ONLY", "RESTRICTED"].map((v) => ({ value: v, label: v.replace("_", " ") }));

export function CampusAdminPage() {
  const { t } = useTranslation();
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const [campuses, setCampuses] = useState<{ id: number; name: string }[]>([]);
  const [campusId, setCampusId] = useState(0);
  const [overview, setOverview] = useState<dashboardService.CampusOverview | null>(null);
  const [pending, setPending] = useState<Membership[]>([]);
  const [buildings, setBuildings] = useState<CampusBuilding[]>([]);
  const [floors, setFloors] = useState<CampusFloor[]>([]);
  const [buildingId, setBuildingId] = useState(0);
  const [floorId, setFloorId] = useState(0);
  const [nodes, setNodes] = useState<NavigationNode[]>([]);
  const [checkpoints, setCheckpoints] = useState<indoorService.QrCheckpoint[]>([]);
  const [qrImages, setQrImages] = useState<Record<number, string>>({});
  const [qrPayloads, setQrPayloads] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [buildingForm, setBuildingForm] = useState({ building_name: "", building_code: "", description: "", latitude: "", longitude: "" });
  const [floorForm, setFloorForm] = useState({ floor_name: "", floor_number: "" });
  const [roomForm, setRoomForm] = useState({ room_name: "", room_number: "", room_type: "", access_classification: "PUBLIC", capacity: "", plan_x: "", plan_y: "" });
  const fileRef = useRef<HTMLInputElement>(null);

  const isSuper = !!user?.is_super_admin || user?.role === "ADMIN";

  const loadFloor = useCallback(async (cid: number, bid: number, fid: number) => {
    if (!cid || !bid || !fid) {
      setNodes([]);
      setCheckpoints([]);
      return;
    }
    const [ns, cps] = await Promise.all([
      indoorService.listNodes(cid, bid, fid),
      indoorService.listQrCheckpoints(cid, bid, fid),
    ]);
    setNodes(ns);
    setCheckpoints(cps);
  }, []);

  const loadCampus = useCallback(async (cid: number) => {
    if (!cid) return;
    const [ov, pend, bs] = await Promise.all([
      dashboardService.getCampusOverview(cid),
      campusService.listCampusMemberships(cid, "PENDING"),
      campusService.listBuildings(cid),
    ]);
    setOverview(ov);
    setPending(pend);
    setBuildings(bs);
    const bid = bs[0]?.id ?? 0;
    setBuildingId(bid);
    const fs = bid ? await campusService.listFloors(cid, bid) : [];
    setFloors(fs);
    const fid = fs[0]?.id ?? 0;
    setFloorId(fid);
    await loadFloor(cid, bid, fid);
  }, [loadFloor]);

  useEffect(() => {
    if (isLoading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const memberships = await campusService.listMyMemberships();
        const adminCampusIds = memberships.filter((m) => m.role === "CAMPUS_ADMIN" && m.status === "APPROVED").map((m) => m.campus_id);
        if (!isSuper && adminCampusIds.length === 0) {
          if (!cancelled) navigate("/dashboard", { replace: true });
          return;
        }
        const all = await campusService.listCampuses();
        const mine = isSuper ? all : all.filter((c) => adminCampusIds.includes(c.id));
        if (cancelled) return;
        setCampuses(mine);
        if (mine[0]) {
          setCampusId(mine[0].id);
          await loadCampus(mine[0].id);
        }
      } catch {
        if (!cancelled) navigate("/dashboard", { replace: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoading, user, isSuper, loadCampus, navigate]);

  async function act(fn: () => Promise<unknown>, msg: string) {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await loadCampus(campusId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("campusAdmin.actionFailed"));
    }
  }

  async function showQr(checkpointId: number, payload: string) {
    setQrPayloads((p) => ({ ...p, [checkpointId]: payload }));
    const url = await QRCode.toDataURL(payload, { width: 220, margin: 2 });
    setQrImages((p) => ({ ...p, [checkpointId]: url }));
  }

  if (isLoading) return <LoadingState message={t("campusAdmin.checkingPermissions")} />;

  const qrNodes = nodes.filter((n) => n.node_type === "QR");
  const checkpointByNode = new Map(checkpoints.map((cp) => [cp.node_id, cp]));
  const optionalNumber = (v: string): number | undefined => (v.trim() === "" ? undefined : Number(v));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Building2 className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-2xl font-bold text-foreground">{t("campusAdmin.title")}</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {t("campusAdmin.subtitle", { campus: campuses.find((c) => c.id === campusId)?.name ?? "" })}
          </p>
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{t("nav.campusAdmin")}</span>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label={t("campusAdmin.title")}>
        {([
          ["campus-overview", t("campusAdmin.navOverview")],
          ["building-management", t("campusAdmin.navBuildings")],
          ["membership-requests", t("campusAdmin.navMemberships")],
        ] as const).map(([sectionId, label]) => (
          <button
            key={sectionId}
            type="button"
            onClick={() => document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" })}
            className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary/10"
          >
            {label}
          </button>
        ))}
      </nav>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">{notice}</p>}

      <Card id="campus-overview" className="scroll-mt-24" title={t("campusAdmin.campusLabel")} description={t("campusAdmin.campusDesc")}>
        <Dropdown
          id="admin-campus"
          options={campuses.map((c) => ({ value: String(c.id), label: c.name }))}
          value={String(campusId || "")}
          onChange={async (v) => {
            setCampusId(Number(v));
            await loadCampus(Number(v));
          }}
          placeholder={t("campusAdmin.selectCampus")}
        />
        {overview && (
          <div className="mt-3 grid grid-cols-3 gap-2 text-center md:grid-cols-5">
            {([
              [t("campusAdmin.tileBuildings"), overview.buildings],
              [t("campusAdmin.tileRooms"), overview.rooms],
              [t("campusAdmin.tileFloorPlans"), overview.floor_plans],
              [t("campusAdmin.tileNavNodes"), overview.navigation_nodes],
              [t("campusAdmin.tileQr"), overview.qr_checkpoints],
              [t("campusAdmin.tileEdges"), overview.navigation_edges],
              [t("campusAdmin.tileMemberships"), overview.memberships],
              [t("campusAdmin.tilePending"), overview.pending_memberships],
            ] as const).map(([label, v]) => (
              <div key={label} className="rounded-xl bg-slate-50 py-2">
                <p className="font-heading text-lg font-bold text-foreground">{v}</p>
                <p className="text-[11px] font-bold uppercase text-slate-500">{label}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <section id="building-management" className="scroll-mt-24 space-y-3">
        <h2 className="font-heading text-xl font-bold text-foreground">{t("campusAdmin.buildingManagementTitle")}</h2>
        <Card>
          {buildings.length === 0 ? (
            <p className="text-sm text-slate-500">{t("campusAdmin.buildingsEmpty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-3 font-bold">{t("campusAdmin.buildingName")}</th>
                    <th className="py-2 pr-3 font-bold">{t("campusAdmin.buildingCode")}</th>
                    <th className="py-2 pr-3 font-bold">{t("campusAdmin.description")}</th>
                    <th className="py-2 font-bold">GPS</th>
                  </tr>
                </thead>
                <tbody>
                  {buildings.map((b) => (
                    <tr key={b.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-2.5 pr-3 font-semibold">{b.building_name ?? b.building_code}</td>
                      <td className="py-2.5 pr-3">{b.building_code}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{b.description}</td>
                      <td className="py-2.5 text-slate-500">
                        {b.latitude != null && b.longitude != null ? `${b.latitude.toFixed(4)}, ${b.longitude.toFixed(4)}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      <Card id="membership-requests" className="scroll-mt-24" title={t("campusAdmin.requestsTitle")} description={t("campusAdmin.requestsDesc")}>
        {pending.length === 0 ? (
          <p className="text-sm text-slate-500">{t("campusAdmin.noPending")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3 font-bold">{t("campusAdmin.colUser")}</th>
                  <th className="py-2 pr-3 font-bold">{t("campusAdmin.colRole")}</th>
                  <th className="py-2 font-bold">{t("campusAdmin.colActions")}</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((m) => (
                  <tr key={m.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 pr-3">{m.user_full_name ?? m.user_email}</td>
                    <td className="py-2.5 pr-3">{t(`status.${m.role}`, { defaultValue: m.role })}</td>
                    <td className="py-2.5">
                      <span className="flex gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => void act(() => campusService.updateMembership(campusId, m.id, { status: "APPROVED" }), t("campusAdmin.approved"))}>{t("campusAdmin.approve")}</Button>
                        <Button size="sm" variant="danger" onClick={() => void act(() => campusService.updateMembership(campusId, m.id, { status: "REJECTED" }), t("campusAdmin.rejected"))}>{t("campusAdmin.reject")}</Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={t("campusAdmin.addBuildingTitle")}>
        <form
          className="grid gap-3 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              () =>
                campusService.createBuilding(campusId, {
                  building_name: buildingForm.building_name || undefined,
                  building_code: buildingForm.building_code,
                  description: buildingForm.description,
                  latitude: optionalNumber(buildingForm.latitude),
                  longitude: optionalNumber(buildingForm.longitude),
                }),
              t("campusAdmin.buildingCreated"),
            );
          }}
        >
          <Input label={t("campusAdmin.buildingName")} value={buildingForm.building_name} onChange={(e) => setBuildingForm({ ...buildingForm, building_name: e.target.value })} />
          <Input label={t("campusAdmin.buildingCode")} required value={buildingForm.building_code} onChange={(e) => setBuildingForm({ ...buildingForm, building_code: e.target.value })} />
          <Input label={t("campusAdmin.description")} required value={buildingForm.description} onChange={(e) => setBuildingForm({ ...buildingForm, description: e.target.value })} className="md:col-span-2" />
          <Input label={t("campusAdmin.latitudeOpt")} inputMode="decimal" value={buildingForm.latitude} onChange={(e) => setBuildingForm({ ...buildingForm, latitude: e.target.value })} />
          <Input label={t("campusAdmin.longitudeOpt")} inputMode="decimal" value={buildingForm.longitude} onChange={(e) => setBuildingForm({ ...buildingForm, longitude: e.target.value })} />
          <Button type="submit" variant="secondary" className="md:col-span-2">{t("campusAdmin.createBuilding")}</Button>
        </form>
      </Card>

      <Card title={t("campusAdmin.contentTitle")} description={t("campusAdmin.contentDesc")}>
        <div className="grid gap-3 md:grid-cols-2">
          <Dropdown
            id="admin-building"
            label={t("campusAdmin.buildingLabel")}
            options={buildings.map((b) => ({ value: String(b.id), label: b.building_name ?? b.building_code }))}
            value={String(buildingId || "")}
            onChange={async (v) => {
              const bid = Number(v);
              setBuildingId(bid);
              const fs = await campusService.listFloors(campusId, bid).catch(() => []);
              setFloors(fs);
              const fid = fs[0]?.id ?? 0;
              setFloorId(fid);
              await loadFloor(campusId, bid, fid);
            }}
            placeholder={t("campusAdmin.selectBuilding")}
          />
          <Dropdown
            id="admin-floor"
            label={t("campusAdmin.floorLabel")}
            options={floors.map((f) => ({ value: String(f.id), label: f.floor_name }))}
            value={String(floorId || "")}
            onChange={async (v) => {
              setFloorId(Number(v));
              await loadFloor(campusId, buildingId, Number(v));
            }}
            placeholder={t("campusAdmin.selectFloor")}
          />
        </div>

        <form
          className="mt-4 grid gap-3 md:grid-cols-[1fr_140px_auto] md:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              () => campusService.createFloor(campusId, buildingId, { floor_name: floorForm.floor_name, floor_number: optionalNumber(floorForm.floor_number) }),
              t("campusAdmin.floorCreated"),
            );
          }}
        >
          <Input label={t("campusAdmin.newFloorName")} required value={floorForm.floor_name} onChange={(e) => setFloorForm({ ...floorForm, floor_name: e.target.value })} />
          <Input label={t("campusAdmin.floorNumberOpt")} inputMode="numeric" value={floorForm.floor_number} onChange={(e) => setFloorForm({ ...floorForm, floor_number: e.target.value })} />
          <Button type="submit" variant="outline">{t("campusAdmin.addFloor")}</Button>
        </form>

        <form
          className="mt-4 grid gap-3 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              () =>
                campusService.createRoom(campusId, buildingId, floorId, {
                  room_name: roomForm.room_name,
                  room_number: Number(roomForm.room_number),
                  room_type: roomForm.room_type,
                  access_classification: roomForm.access_classification,
                  capacity: optionalNumber(roomForm.capacity),
                  plan_x: optionalNumber(roomForm.plan_x),
                  plan_y: optionalNumber(roomForm.plan_y),
                }),
              t("campusAdmin.roomCreated"),
            );
          }}
        >
          <Input label={t("campusAdmin.roomName")} required value={roomForm.room_name} onChange={(e) => setRoomForm({ ...roomForm, room_name: e.target.value })} />
          <Input label={t("campusAdmin.roomNumber")} required inputMode="numeric" value={roomForm.room_number} onChange={(e) => setRoomForm({ ...roomForm, room_number: e.target.value })} />
          <Input label={t("campusAdmin.roomType")} required value={roomForm.room_type} onChange={(e) => setRoomForm({ ...roomForm, room_type: e.target.value })} />
          <Dropdown
            id="room-classification"
            label={t("campusAdmin.classification")}
            options={CLASSIFICATIONS}
            value={roomForm.access_classification}
            onChange={(v) => setRoomForm({ ...roomForm, access_classification: v })}
          />
          <Input label={t("campusAdmin.capacityOpt")} inputMode="numeric" value={roomForm.capacity} onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input label={t("campusAdmin.planX")} inputMode="decimal" value={roomForm.plan_x} onChange={(e) => setRoomForm({ ...roomForm, plan_x: e.target.value })} />
            <Input label={t("campusAdmin.planY")} inputMode="decimal" value={roomForm.plan_y} onChange={(e) => setRoomForm({ ...roomForm, plan_y: e.target.value })} />
          </div>
          <Button type="submit" variant="secondary" className="md:col-span-2">{t("campusAdmin.createRoom")}</Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".png,.jpg,.jpeg,.pdf" className="text-sm" />
          <Button
            size="sm"
            onClick={() => {
              const file = fileRef.current?.files?.[0];
              if (!file) {
                setError(t("campusAdmin.chooseFileFirst"));
                return;
              }
              void act(() => indoorService.uploadFloorPlan(campusId, buildingId, floorId, file), t("campusAdmin.planUploaded"));
            }}
          >
            {t("campusAdmin.uploadPlan")}
          </Button>
        </div>

        <h3 className="mb-2 mt-5 text-sm font-bold text-slate-800">{t("campusAdmin.qrTitle")}</h3>
        {qrNodes.length === 0 ? (
          <p className="text-sm text-slate-500">{t("campusAdmin.noQrNodes")}</p>
        ) : (
          <ul className="space-y-3">
            {qrNodes.map((node) => {
              const cp = checkpointByNode.get(node.id);
              return (
                <li key={node.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{t("campusAdmin.qrNodeLabel", { id: node.id })}{node.label ? ` · ${node.label}` : ""} {cp ? `· ${cp.status}` : `· ${t("campusAdmin.qrNoCheckpoint")}`}</span>
                    <span className="flex gap-1.5">
                      {!cp && (
                        <Button size="sm" variant="secondary" onClick={async () => {
                          const created = await indoorService.createQrCheckpoint(campusId, buildingId, floorId, node.id).catch((e: unknown) => {
                            setError(e instanceof ApiError ? e.message : t("campusAdmin.qrCreateFailed"));
                            return null;
                          });
                          if (created) {
                            await showQr(created.id, created.qr_payload);
                            await loadCampus(campusId);
                          }
                        }}>
                          {t("campusAdmin.createQr")}
                        </Button>
                      )}
                      {cp && cp.status === "ACTIVE" && (
                        <>
                          <Button size="sm" variant="secondary" onClick={async () => {
                            const regen = await indoorService.regenerateQrCheckpoint(campusId, buildingId, floorId, cp.id).catch((e: unknown) => {
                              setError(e instanceof ApiError ? e.message : t("campusAdmin.qrRegenFailed"));
                              return null;
                            });
                            if (regen) {
                              await showQr(regen.id, regen.qr_payload);
                              setNotice(t("campusAdmin.qrRegenerated"));
                            }
                          }}>
                            {t("campusAdmin.regenerate")}
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => void act(() => indoorService.revokeQrCheckpoint(campusId, buildingId, floorId, cp.id), t("campusAdmin.qrRevoked"))}>
                            {t("campusAdmin.revoke")}
                          </Button>
                        </>
                      )}
                    </span>
                  </div>
                  {cp && qrImages[cp.id] && (
                    <div className="mt-2 flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={qrImages[cp.id]} alt="QR checkpoint code" width={140} height={140} className="rounded-lg border" />
                      <code className="break-all text-[11px] text-slate-500">{qrPayloads[cp.id]}</code>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
