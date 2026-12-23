"use client";

import { useEffect, useMemo, useState } from "react";
import {
  estimateEtaSeconds,
  formatClockArrival,
  formatMeters,
  formatTime,
  haversineMeters,
} from "@/lib/api";
import { IconLocate, IconTurnRight, IconVolume } from "@/lib/icons";
import type { Building, NavigationResponse, TravelMode } from "@/types/campus";

type Props = {
  destination: Building;
  userCoords: { latitude: number; longitude: number } | null;
  route: NavigationResponse | null;
  travelMode: TravelMode;
  activeStepIndex: number;
  onChangeStep: (idx: number) => void;
  onRecenter: () => void;
  onFinish: () => void;
};

export default function LiveNavigationView({
  destination,
  userCoords,
  route,
  travelMode,
  activeStepIndex,
  onChangeStep,
  onRecenter,
  onFinish,
}: Props) {
  const [voiceOn, setVoiceOn] = useState(true);

  const steps = useMemo(() => {
    if (route && route.steps.length > 0) {
      return route.steps.map((s) => ({
        title: `Elekea ${s.to_name}`,
        subtitle: `Kutoka ${s.from_name}`,
        distance: s.distance,
        duration: estimateEtaSeconds(s.distance, travelMode, travelMode === "walk" ? s.estimated_time : undefined),
      }));
    }
    const totalDist = userCoords
      ? haversineMeters([userCoords.latitude, userCoords.longitude], destination.coords)
      : 220;
    const totalDur = estimateEtaSeconds(totalDist, travelMode);
    return [
      {
        title: `Baada ya mita ${Math.max(30, Math.round(totalDist / 2))}, pinda kuelekea ${destination.shortCode}`,
        subtitle: `Fuata njia kuu ya kampasi kuelekea ${destination.name}`,
        distance: Math.max(30, Math.round(totalDist / 2)),
        duration: Math.round(totalDur / 2),
      },
      {
        title: `Umekaribia ${destination.name}`,
        subtitle: destination.floorName ? `Ingia ${destination.floorName}` : "Utaona jengo upande wa mbele",
        distance: Math.max(20, Math.round(totalDist / 2)),
        duration: Math.round(totalDur / 2),
      },
    ];
  }, [route, userCoords, destination, travelMode]);

  const safeIdx = Math.min(Math.max(0, activeStepIndex), steps.length - 1);
  const current = steps[safeIdx];
  const remainingSteps = steps.slice(safeIdx);
  const remainingDistance = remainingSteps.reduce((acc, s) => acc + s.distance, 0);
  const remainingSeconds = remainingSteps.reduce((acc, s) => acc + s.duration, 0);
  const progressPct = Math.round(((safeIdx + 1) / steps.length) * 100);

  // Spoken turn-by-turn guidance via Web Speech API (optional, respects mute toggle)
  useEffect(() => {
    if (!voiceOn || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(current.title);
    utter.lang = "sw-TZ";
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [safeIdx, voiceOn, current.title]);

  return (
    <>
      {/* Green Turn-by-Turn Top Banner (Screen 5) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[820] p-3 md:p-4">
        <div className="pointer-events-auto mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#15803D] px-4 py-3.5 text-white shadow-float">
          <div className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-white/15">
            <IconTurnRight size={26} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-base font-bold leading-tight">{current.title}</p>
            <p className="mt-1 truncate text-xs text-emerald-100">
              {current.subtitle} · {formatMeters(current.distance)}
            </p>
          </div>
          <span className="flex-none rounded-lg bg-white/15 px-2 py-1 text-[11px] font-bold">
            {safeIdx + 1}/{steps.length}
          </span>
        </div>
      </div>

      {/* Right Floating Live Nav Controls (Screen 5) */}
      <div className="fixed right-3 top-28 z-[820] flex flex-col gap-2 md:right-5">
        <button
          type="button"
          onClick={() => setVoiceOn((v) => !v)}
          aria-label={voiceOn ? "Zima sauti" : "Washa sauti"}
          title={voiceOn ? "Zima sauti" : "Washa sauti"}
          className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-[#0B2545] shadow-soft hover:bg-slate-50"
        >
          <IconVolume size={18} muted={!voiceOn} />
        </button>
        <button
          type="button"
          onClick={onRecenter}
          aria-label="Rudisha kwenye eneo langu"
          title="Rudisha kwenye eneo langu"
          className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-[#1D6FD8] shadow-soft hover:bg-slate-50"
        >
          <IconLocate size={18} />
        </button>
      </div>

      {/* Bottom Live ETA & Amber Finish CTA (Screen 5) */}
      <div className="fixed inset-x-0 bottom-0 z-[850] p-3 md:p-4">
        <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-float">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="font-heading text-xl font-bold text-[#0B2545]">
                {formatClockArrival(remainingSeconds)} ·{" "}
                <span className="text-[#15803D]">{formatTime(remainingSeconds)}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatMeters(remainingDistance)} zimebaki · {destination.name}
              </p>
            </div>
            {steps.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChangeStep(Math.max(0, safeIdx - 1))}
                  disabled={safeIdx === 0}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Nyuma
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStep(Math.min(steps.length - 1, safeIdx + 1))}
                  disabled={safeIdx >= steps.length - 1}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Mbele
                </button>
              </div>
            )}
          </div>

          {/* Progress Bar */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-[#1D6FD8] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <button
            type="button"
            onClick={onFinish}
            className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-2xl bg-[#F59E0B] px-5 text-sm font-bold text-[#0B2545] shadow-soft transition hover:brightness-105"
          >
            Maliza Safari
          </button>
        </div>
      </div>
    </>
  );
}
