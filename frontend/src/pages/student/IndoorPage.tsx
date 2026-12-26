import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, CameraOff, Route as RouteIcon, ScanLine } from "lucide-react";
import * as campusService from "@/services/campus.service";
import * as indoorService from "@/services/indoor.service";
import { ApiError } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { cn } from "@/utils/cn";
import type { IndoorRoute, NodeRef } from "@/types";

// BarcodeDetector is not yet in the standard TS DOM lib everywhere.
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (options?: { formats: string[] }) => BarcodeDetectorLike;
interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: BarcodeDetectorCtor;
}

export function IndoorPage() {
  const { t } = useTranslation();
  const [campusId, setCampusId] = useState<string>("");
  const [buildingId, setBuildingId] = useState<string>("");
  const [floorId, setFloorId] = useState<string>("");
  const [planUrl, setPlanUrl] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState("");
  const [resolvedNode, setResolvedNode] = useState<NodeRef | null>(null);
  const [destRoomId, setDestRoomId] = useState<string>("");
  const [startMode, setStartMode] = useState<string>("qr");
  const [startRoomId, setStartRoomId] = useState<string>("");
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [route, setRoute] = useState<IndoorRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const campusesQuery = useQuery({ queryKey: ["campuses"], queryFn: () => campusService.listCampuses() });
  const effectiveCampusId = campusId || (campusesQuery.data?.[0] ? String(campusesQuery.data[0].id) : "");

  const buildingsQuery = useQuery({
    queryKey: ["buildings", effectiveCampusId],
    queryFn: () => campusService.listBuildings(Number(effectiveCampusId)),
    enabled: effectiveCampusId !== "",
    retry: false,
  });
  const effectiveBuildingId = buildingId || (buildingsQuery.data?.[0] ? String(buildingsQuery.data[0].id) : "");

  const floorsQuery = useQuery({
    queryKey: ["floors", effectiveCampusId, effectiveBuildingId],
    queryFn: () => campusService.listFloors(Number(effectiveCampusId), Number(effectiveBuildingId)),
    enabled: effectiveCampusId !== "" && effectiveBuildingId !== "",
    retry: false,
  });
  const effectiveFloorId = floorId || (floorsQuery.data?.[0] ? String(floorsQuery.data[0].id) : "");

  const floorDataQuery = useQuery({
    queryKey: ["floor-data", effectiveCampusId, effectiveBuildingId, effectiveFloorId],
    queryFn: async () => {
      const cid = Number(effectiveCampusId);
      const bid = Number(effectiveBuildingId);
      const fid = Number(effectiveFloorId);
      const [plans, nodes, rooms] = await Promise.all([
        indoorService.listFloorPlans(cid, bid, fid),
        indoorService.listNodes(cid, bid, fid),
        indoorService.listFloorRooms(cid, bid, fid),
      ]);
      return { plans, nodes, rooms };
    },
    enabled: effectiveCampusId !== "" && effectiveBuildingId !== "" && effectiveFloorId !== "",
    retry: false,
  });

  // Latest plan image as a blob URL (revoked when it changes/unmounts).
  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    const plans = floorDataQuery.data?.plans ?? [];
    const latest = plans[plans.length - 1];
    if (latest && effectiveCampusId && effectiveBuildingId && effectiveFloorId) {
      indoorService
        .fetchFloorPlanObjectUrl(Number(effectiveCampusId), Number(effectiveBuildingId), Number(effectiveFloorId), latest.id)
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          objectUrl = url;
          setPlanUrl(url);
        })
        .catch(() => {
          if (!cancelled) setPlanUrl(null);
        });
    } else {
      setPlanUrl(null);
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [floorDataQuery.data, effectiveCampusId, effectiveBuildingId, effectiveFloorId]);

  // Reset downstream selections whenever the floor changes.
  useEffect(() => {
    setResolvedNode(null);
    setRoute(null);
    setDestRoomId("");
  }, [effectiveCampusId, effectiveBuildingId, effectiveFloorId]);

  useEffect(() => () => stopScanning(), []);

  const buildingRoomsQuery = useQuery({
    queryKey: ["building-rooms", effectiveCampusId, effectiveBuildingId],
    queryFn: () => indoorService.listBuildingRooms(Number(effectiveCampusId), Number(effectiveBuildingId)),
    enabled: effectiveCampusId !== "" && effectiveBuildingId !== "",
    retry: false,
  });
  const buildingRooms = buildingRoomsQuery.data ?? [];

  const pathSet = useMemo(() => new Set<number>(route?.node_path ?? []), [route]);

  function stopScanning() {
    if (scanTimerRef.current !== null) window.clearInterval(scanTimerRef.current);
    scanTimerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  }

  async function startScanning() {
    setError(null);
    const Detector = (window as unknown as WindowWithBarcodeDetector).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setError(t("indoor.cameraUnsupported"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      setScanning(true);
      const detector = new Detector({ formats: ["qr_code"] });
      scanTimerRef.current = window.setInterval(() => {
        detector
          .detect(video)
          .then((barcodes) => {
            const raw = barcodes[0]?.rawValue;
            if (raw) {
              setQrToken(raw);
              stopScanning();
            }
          })
          .catch(() => undefined);
      }, 500);
    } catch {
      setError(t("indoor.cameraDenied"));
      stopScanning();
    }
  }

  async function handleResolve() {
    setError(null);
    setRoute(null);
    setBusy(true);
    try {
      const result = await indoorService.resolveQr(Number(effectiveCampusId), qrToken.trim());
      setResolvedNode(result.node);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("indoor.invalidQr"));
    } finally {
      setBusy(false);
    }
  }

  async function handleRoute() {
    setError(null);
    setBusy(true);
    try {
      const payload: indoorService.IndoorRoutePayload = { toRoomId: Number(destRoomId), accessibleOnly };
      if (startMode === "room") {
        if (!startRoomId) throw new Error(t("indoor.chooseStartRoom"));
        payload.fromRoomId = Number(startRoomId);
      } else if (qrToken.trim()) payload.fromQrToken = qrToken.trim();
      else if (resolvedNode) payload.fromNodeId = resolvedNode.node_id;
      else throw new Error(t("indoor.scanFirst"));
      setRoute(await indoorService.calculateIndoorRoute(Number(effectiveCampusId), payload));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("indoor.noRoute"));
    } finally {
      setBusy(false);
    }
  }

  const nodes = floorDataQuery.data?.nodes ?? [];


  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-bold text-foreground">{t("indoor.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("indoor.subtitle")}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      <Card>
        <div className="grid gap-3 md:grid-cols-3">
          <Dropdown
            id="indoor-campus"
            label={t("indoor.campus")}
            options={(campusesQuery.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            value={effectiveCampusId}
            onChange={(v) => {
              setCampusId(v);
              setBuildingId("");
              setFloorId("");
            }}
            placeholder={t("indoor.selectCampus")}
          />
          <Dropdown
            id="indoor-building"
            label={t("indoor.building")}
            options={(buildingsQuery.data ?? []).map((b) => ({ value: String(b.id), label: b.building_name ?? b.building_code }))}
            value={effectiveBuildingId}
            onChange={(v) => {
              setBuildingId(v);
              setFloorId("");
            }}
            placeholder={t("indoor.selectBuilding")}
          />
          <Dropdown
            id="indoor-floor"
            label={t("indoor.floor")}
            options={(floorsQuery.data ?? []).map((f) => ({ value: String(f.id), label: f.floor_name }))}
            value={effectiveFloorId}
            onChange={setFloorId}
            placeholder={t("indoor.selectFloor")}
          />
        </div>

        <div className="relative mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          {floorDataQuery.isPending && effectiveFloorId ? (
            <LoadingState message={t("indoor.loadingPlan")} />
          ) : planUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={planUrl} alt={t("campusAdmin.tileFloorPlans")} className="w-full" />
          ) : (
            <div className="p-2">
              <EmptyState title={t("indoor.noPlanTitle")} description={t("indoor.noPlanText")} />
            </div>
          )}
          {nodes.map((node) => (
            <span
              key={node.id}
              title={`${node.node_type}${node.label ? ` · ${node.label}` : ""}`}
              className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              style={{
                left: `${node.x * 100}%`,
                top: `${node.y * 100}%`,
                backgroundColor:
                  resolvedNode?.node_id === node.id
                    ? "var(--nav-success)"
                    : pathSet.has(node.id)
                      ? "var(--nav-route)"
                      : "var(--surface)",
                borderColor:
                  resolvedNode?.node_id === node.id
                    ? "var(--nav-success)"
                    : pathSet.has(node.id)
                      ? "var(--nav-route)"
                      : "var(--nav-current)",
              }}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">{t("indoor.markersLegend")}</p>

        <video ref={videoRef} className={cn("mt-3 w-full rounded-xl bg-black", !scanning && "hidden")} playsInline muted />
      </Card>

      <Card title={t("indoor.whereAmITitle")} description={t("indoor.whereAmIDesc")}>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Input name="qrToken" placeholder={t("indoor.pasteTokenPlaceholder")} value={qrToken} onChange={(e) => setQrToken(e.target.value)} />
          </div>
          <Button variant="outline" onClick={() => (scanning ? stopScanning() : void startScanning())}>
            {scanning ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {scanning ? t("indoor.stopCamera") : t("indoor.scanCamera")}
          </Button>
          <Button onClick={() => void handleResolve()} disabled={busy || !qrToken.trim()}>
            <ScanLine className="h-4 w-4" /> {t("indoor.resolve")}
          </Button>
        </div>
        {resolvedNode && (
          <p role="status" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
            {t("indoor.youAreAt", { id: resolvedNode.node_id, type: resolvedNode.node_type.replace("_", " "), floor: resolvedNode.floor_id, room: resolvedNode.room_name ? t("indoor.roomSuffix", { room: resolvedNode.room_name }) : "" })}
          </p>
        )}
      </Card>

      <Card title={t("indoor.routeCardTitle")} description={t("indoor.routeCardDesc")}>
        <div className="grid gap-3 md:grid-cols-2">
          <Dropdown
            id="start-mode"
            label={t("indoor.startModeLabel")}
            options={[
              { value: "qr", label: t("indoor.startQr") },
              { value: "room", label: t("indoor.startRoom") },
            ]}
            value={startMode}
            onChange={setStartMode}
          />
          {startMode === "room" && (
            <Dropdown
              id="start-room"
              label={t("indoor.startRoomLabel")}
              options={buildingRooms.map((r) => ({ value: String(r.id), label: `${r.room_name}${r.floor_name ? ` · ${r.floor_name}` : ""}` }))}
              value={startRoomId}
              onChange={setStartRoomId}
              placeholder={t("indoor.selectStartRoom")}
            />
          )}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <Dropdown
            id="dest-room"
            label={t("indoor.destRoomLabel")}
            options={buildingRooms.map((r) => ({ value: String(r.id), label: `${r.room_name}${r.floor_name ? ` · ${r.floor_name}` : ""} (${r.room_type})` }))}
            value={destRoomId}
            onChange={setDestRoomId}
            placeholder={t("indoor.selectRoom")}
          />
          <Button variant="secondary" onClick={() => void handleRoute()} disabled={busy || !destRoomId}>
            <RouteIcon className="h-4 w-4" /> {busy ? t("indoor.calculatingRoute") : t("indoor.calculateRoute")}
          </Button>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={accessibleOnly} onChange={(e) => setAccessibleOnly(e.target.checked)} className="h-4 w-4 accent-primary" />
          {t("indoor.accessibleOnly")}
        </label>
        {route && (
          <div className="mt-4 rounded-xl bg-primary/10 px-4 py-3 text-sm">
            <p className="font-semibold text-foreground">
              {t("indoor.routeSummary", { distance: Math.round(route.total_distance_m), minutes: Math.max(1, Math.round(route.estimated_time_seconds / 60)), stairs: route.requires_stairs ? t("indoor.usesStairs") : t("indoor.noStairs") })}
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-700">
              {route.steps.map((step, i) => (
                <li key={i}>
                  {t("indoor.stepLeg", { from: step.from_node_id, to: step.to_node_id, distance: step.distance_m, stairs: step.requires_stairs ? t("indoor.stairsWord") : "" })}
                </li>
              ))}
            </ol>
          </div>
        )}
      </Card>
    </div>
  );
}
