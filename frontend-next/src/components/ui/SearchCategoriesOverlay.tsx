"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_META } from "@/data/buildings";
import {
  clearRecentSearches,
  formatMeters,
  getRecentSearches,
  haversineMeters,
  saveRecentSearch,
  transcribeVoiceQuery,
} from "@/lib/api";
import {
  CategoryIcon,
  IconBack,
  IconBuilding,
  IconClock,
  IconMic,
  IconSearch,
} from "@/lib/icons";
import type { Building, BuildingCategory } from "@/types/campus";

type Props = {
  open: boolean;
  buildings: Building[];
  userCoords: { latitude: number; longitude: number } | null;
  initialQuery?: string;
  onClose: () => void;
  onSelectBuilding: (b: Building) => void;
  onPickCategory: (cat: Exclude<BuildingCategory, "all">) => void;
};

export default function SearchCategoriesOverlay({
  open,
  buildings,
  userCoords,
  initialQuery = "",
  onClose,
  onSelectBuilding,
  onPickCategory,
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [recents, setRecents] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setRecents(getRecentSearches());
      setVoiceError(null);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open, initialQuery]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return buildings.filter((b) =>
      [b.name, b.shortCode, b.buildingName, b.roomType, b.description, b.category]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [buildings, query]);

  const suggestedRecents = useMemo(() => {
    if (recents.length > 0) return recents;
    return [
      "Main Library (Maktaba Kuu)",
      "Administration Block",
      "Science & ICT Complex",
      "Nyerere Hall",
    ];
  }, [recents]);

  function handleSelect(b: Building) {
    setRecents(saveRecentSearch(b.name));
    onSelectBuilding(b);
  }

  function handleRecentClick(term: string) {
    const exact = buildings.find((b) => b.name.toLowerCase().includes(term.toLowerCase().split(" (")[0]));
    if (exact) {
      handleSelect(exact);
    } else {
      setQuery(term);
    }
  }

  async function toggleVoice() {
    if (transcribing) return;
    setVoiceError(null);

    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceError("Browser hii haiungi mkono kurekodi sauti.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mime || "audio/webm" });
        if (blob.size < 200) return;
        setTranscribing(true);
        try {
          const ext = (recorder.mimeType || "").includes("mp4") ? "mp4" : "webm";
          const res = await transcribeVoiceQuery(blob, `search.${ext}`);
          if (res.text) setQuery(res.text);
        } catch (err) {
          setVoiceError(err instanceof Error ? err.message : "Imeshindikana kutafsiri sauti.");
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
    } catch {
      setVoiceError("Ruhusa ya microphone imekataliwa.");
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[920] flex flex-col bg-[#F8FAFC]">
      {/* Top Search Header */}
      <div className="border-b border-slate-200 bg-white px-3 pb-3 pt-4 shadow-sm md:px-6">
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Rudi nyuma"
            className="grid h-11 w-11 flex-none place-items-center rounded-xl text-[#0B2545] transition hover:bg-slate-100"
          >
            <IconBack size={20} />
          </button>

          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <IconSearch size={18} />
            </span>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                recording
                  ? "Inarekodi... bonyeza mic kumaliza"
                  : transcribing
                  ? "Inatafsiri sauti..."
                  : "Tafuta jengo, ofisi au darasa..."
              }
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-10 text-sm text-slate-900 outline-none transition focus:border-[#1D6FD8] focus:bg-white focus:ring-4 focus:ring-blue-100"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Futa"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-xs font-bold text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                ×
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={toggleVoice}
            disabled={transcribing}
            title="Tafuta kwa sauti (Gemini Transcribe)"
            aria-label="Tafuta kwa sauti"
            className={`grid h-11 w-11 flex-none place-items-center rounded-xl border transition ${
              recording
                ? "animate-pulse border-red-300 bg-red-500 text-white"
                : "border-slate-200 bg-white text-[#0B2545] hover:bg-slate-50"
            }`}
          >
            <IconMic size={18} />
          </button>
        </div>
        {voiceError && (
          <p className="mx-auto mt-2 max-w-2xl rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
            {voiceError}
          </p>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 md:px-6">
        <div className="mx-auto max-w-2xl space-y-6">
          {/* Live Search Matches */}
          {query.trim().length > 0 && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Matokeo ya Utafutaji ({matches.length})
                </h2>
              </div>
              {matches.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                  Hakuna eneo lililopatikana kwa “{query}”. Jaribu jina lingine au chagua category hapa chini.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
                  {matches.map((b) => {
                    const dist = userCoords
                      ? haversineMeters([userCoords.latitude, userCoords.longitude], b.coords)
                      : null;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => handleSelect(b)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                      >
                        <div className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-blue-50 text-[#0B2545]">
                          <CategoryIcon category={b.category} size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[#0B2545]">{b.name}</p>
                          <p className="truncate text-xs text-slate-500">
                            {b.buildingName || "MUST Campus"} · {b.shortCode}
                            {dist !== null ? ` · ${formatMeters(dist)}` : ""}
                          </p>
                        </div>
                        {b.accessible && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Accessible
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Historia ya Utafutaji */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0B2545]">Historia ya Utafutaji</h2>
              {recents.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearRecentSearches();
                    setRecents([]);
                  }}
                  className="text-xs font-semibold text-[#1D6FD8] hover:underline"
                >
                  Futa zote
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
              {suggestedRecents.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handleRecentClick(term)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-slate-700 transition hover:bg-slate-50"
                >
                  <span className="text-slate-400">
                    {recents.includes(term) ? <IconClock size={16} /> : <IconBuilding size={16} />}
                  </span>
                  <span className="truncate font-medium">{term}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Categories 2-column grid matching Screen 3 */}
          <section className="pb-6">
            <h2 className="mb-3 text-sm font-bold text-[#0B2545]">Categories</h2>
            <div className="grid grid-cols-2 gap-3">
              {CATEGORY_META.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => {
                    onPickCategory(cat.value);
                    onClose();
                  }}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-3 py-5 text-center shadow-card transition hover:-translate-y-0.5 hover:border-[#1D6FD8] hover:shadow-soft"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-[#0B2545]">
                    <CategoryIcon category={cat.value} size={22} />
                  </span>
                  <span className="text-xs font-bold leading-snug text-[#0B2545]">{cat.label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
