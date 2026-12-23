"use client";

import { useState } from "react";
import { formatMeters, haversineMeters } from "@/lib/api";
import {
  AmenityIcon,
  IconBack,
  IconChevronRight,
  IconPin,
  IconShare,
  IconStar,
} from "@/lib/icons";
import type { Building } from "@/types/campus";

const AMENITY_LABELS: Record<"wifi" | "accessible" | "restrooms" | "parking", string> = {
  wifi: "WiFi",
  accessible: "Access Ramp",
  restrooms: "Restrooms",
  parking: "Parking",
};

type Props = {
  building: Building;
  userCoords: { latitude: number; longitude: number } | null;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onBack: () => void;
  onGetDirections: () => void;
};

export default function BuildingDetailsSheet({
  building,
  userCoords,
  isFavorite,
  onToggleFavorite,
  onBack,
  onGetDirections,
}: Props) {
  const [expandedFloor, setExpandedFloor] = useState<string | null>(
    building.floorDetails?.[0]?.name || null
  );
  const [shareNote, setShareNote] = useState<string | null>(null);

  const dist = userCoords
    ? haversineMeters([userCoords.latitude, userCoords.longitude], building.coords)
    : null;

  const floors =
    building.floorDetails && building.floorDetails.length > 0
      ? building.floorDetails
      : (building.floors || ["Ghorofa ya Chini"]).map((name) => ({
          name,
          description: building.roomType || building.description,
          rooms: [building.name],
        }));

  const amenities =
    building.amenities && building.amenities.length > 0
      ? building.amenities
      : (["wifi", "accessible", "restrooms", "parking"] as const).filter(
          (a) => a !== "accessible" || building.accessible !== false
        );

  async function handleShare() {
    const text = `${building.name} (${building.shortCode}) — MUST Campus (${building.coords[0].toFixed(5)}, ${building.coords[1].toFixed(5)})`;
    try {
      if (navigator.share) {
        await navigator.share({ title: building.name, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareNote("Link/coordinates zimenakiliwa!");
    } catch {
      setShareNote("Imeshindikana kushiriki.");
    } finally {
      setTimeout(() => setShareNote(null), 2400);
    }
  }

  return (
    <div className="fixed inset-0 z-[900] flex items-end justify-center bg-[#0B2545]/35 backdrop-blur-[2px] md:items-center md:p-4">
      <article className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-float md:rounded-3xl">
        {/* Hero Image Header (Screen 6) */}
        <div className="relative h-52 w-full flex-none bg-gradient-to-br from-[#0B2545] to-[#1D6FD8]">
          <img
            src={building.image}
            alt={building.name}
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = "/images/placeholder-building.svg";
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B2545]/55 via-transparent to-[#0B2545]/30" />

          <button
            type="button"
            onClick={onBack}
            aria-label="Rudi nyuma"
            className="absolute left-3.5 top-3.5 grid h-10 w-10 place-items-center rounded-full bg-white/95 text-[#0B2545] shadow-soft transition hover:bg-white"
          >
            <IconBack size={19} />
          </button>

          <button
            type="button"
            onClick={() => onToggleFavorite(building.id)}
            aria-label={isFavorite ? "Ondoa kwenye vipendwa" : "Hifadhi kipendwa"}
            className={`absolute right-3.5 top-3.5 grid h-10 w-10 place-items-center rounded-full bg-white/95 shadow-soft transition hover:bg-white ${
              isFavorite ? "text-[#F59E0B]" : "text-slate-500"
            }`}
          >
            <IconStar size={19} filled={isFavorite} />
          </button>

          <span className="absolute bottom-3 left-4 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B2545] shadow-sm">
            {building.shortCode} · {building.indoor === false ? "Outdoor" : "Indoor"}
          </span>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-6 pt-4">
          <h2 className="font-heading text-2xl font-bold leading-tight text-[#0B2545]">
            {building.name}
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-emerald-700">
            <IconPin size={13} className="text-emerald-600" />
            <span>
              {dist !== null ? `Mita ${Math.round(dist)} (${formatMeters(dist)}) kutoka ulipo` : "MUST Main Campus"}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-600">{building.hours || "Fungua 07:30 – 16:30"}</span>
          </p>

          <p className="mt-3 text-sm leading-relaxed text-slate-600">{building.description}</p>

          {/* Action Buttons (Screen 6: Pata Maelekezo + Shiriki Eneo) */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onGetDirections}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1D6FD8] px-4 text-sm font-bold text-white shadow-soft transition hover:bg-blue-700"
            >
              <IconPin size={16} />
              <span>Pata Maelekezo</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-[#0B2545] transition hover:bg-slate-50"
            >
              <IconShare size={15} />
              <span>Shiriki Eneo</span>
            </button>
          </div>
          {shareNote && (
            <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-center text-xs font-semibold text-emerald-700">
              {shareNote}
            </p>
          )}

          {/* Floors Section */}
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Ghorofa &amp; Vyumba
            </h3>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {floors.map((fl) => {
                const isOpen = expandedFloor === fl.name;
                return (
                  <div key={fl.name}>
                    <button
                      type="button"
                      onClick={() => setExpandedFloor(isOpen ? null : fl.name)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0B2545]">{fl.name}</p>
                        <p className="truncate text-xs text-slate-500">{fl.description}</p>
                      </div>
                      <IconChevronRight
                        size={16}
                        className={`flex-none text-slate-400 transition-transform ${isOpen ? "rotate-90" : ""}`}
                      />
                    </button>
                    {isOpen && fl.rooms && fl.rooms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
                        {fl.rooms.map((rm) => (
                          <span
                            key={rm}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                          >
                            {rm}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Amenities Row (Screen 6) */}
          <div className="mt-6">
            <h3 className="mb-3 text-sm font-bold text-[#0B2545]">Amenities</h3>
            <div className="grid grid-cols-4 gap-2">
              {amenities.map((a) => (
                <div
                  key={a}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-slate-100 bg-slate-50 py-3 text-center text-[#0B2545]"
                >
                  <AmenityIcon type={a} size={20} />
                  <span className="text-[10px] font-semibold text-slate-600">
                    {AMENITY_LABELS[a]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
