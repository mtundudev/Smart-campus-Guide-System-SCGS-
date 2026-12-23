"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatMeters,
  formatTime,
  getAIStatus,
  mapLocationToBuilding,
  sendAIChat,
  transcribeVoiceQuery,
} from "@/lib/api";
import type { AIStatusResponse, Building, NavigationResponse } from "@/types/campus";

type ChatEntry = {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
  locations?: Building[];
  route?: NavigationResponse | null;
  toolsUsed?: string[];
};

const STARTER_PROMPTS = [
  "Orodhesha majengo yote ya MUST",
  "Maabara ya kompyuta iko wapi?",
  "Which locations are wheelchair accessible?",
  "Nipe njia kwenda Library",
];

type Props = {
  userCoords: { latitude: number; longitude: number } | null;
  selected: Building | null;
  drawerOpen: boolean;
  onSelectLocation: (building: Building) => void;
  onRouteFound: (route: NavigationResponse, locations: Building[]) => void;
};

export default function CampusAssistant({
  userCoords,
  selected,
  drawerOpen,
  onSelectLocation,
  onRouteFound,
}: Props) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AIStatusResponse | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Karibu! Mimi ni M-SNAP AI. Niulize kwa Kiswahili au Kiingereza kuhusu majengo, vyumba, maabara, au njia za kutembea hapa MUST.",
    },
  ]);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    let mounted = true;
    getAIStatus()
      .then((res) => {
        if (mounted) setStatus(res);
      })
      .catch(() => {
        if (mounted) setStatus({ configured: false, model: "gemini-helium", transcribe_model: "gemini-transcribe-1" });
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (open) listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function submitMessage(rawText: string) {
    const text = rawText.trim();
    if (!text || loading) return;

    setInput("");
    const userEntry: ChatEntry = { id: `u-${Date.now()}`, role: "user", text };
    setMessages((prev) => [...prev, userEntry]);
    setLoading(true);

    try {
      const res = await sendAIChat({
        message: text,
        previous_interaction_id: interactionId,
        latitude: userCoords?.latitude ?? null,
        longitude: userCoords?.longitude ?? null,
        selected_location_id: selected?.backendId ?? null,
      });

      if (res.interaction_id) setInteractionId(res.interaction_id);
      const suggested = (res.suggested_locations || []).map(mapLocationToBuilding);

      const botEntry: ChatEntry = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: res.reply,
        locations: suggested,
        route: res.route ?? null,
        toolsUsed: res.tools_used,
      };
      setMessages((prev) => [...prev, botEntry]);

      if (res.route) {
        onRouteFound(res.route, suggested);
      } else if (suggested.length === 1) {
        onSelectLocation(suggested[0]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "error",
          text:
            err instanceof Error
              ? err.message
              : "Imeshindikana kuwasiliana na M-SNAP AI. Angalia kama GEMINI_API_KEY imewekwa.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function resetConversation() {
    setInteractionId(null);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: "assistant",
        text: "Mazungumzo mapya yameanza. Uliza chochote kuhusu MUST campus!",
      },
    ]);
  }

  async function toggleVoiceRecording() {
    if (transcribing || loading) return;

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "error", text: "Browser hii haiungi mkono kurekodi sauti." },
      ]);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) =>
        MediaRecorder.isTypeSupported(t)
      );
      const recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const mime = recorder.mimeType || preferredMime || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size < 200) return;

        setTranscribing(true);
        try {
          const ext = mime.includes("mp4") ? "mp4" : "webm";
          const result = await transcribeVoiceQuery(blob, `voice.${ext}`);
          if (result.text) {
            setInput(result.text);
            await submitMessage(result.text);
          }
        } catch (err) {
          setMessages((prev) => [
            ...prev,
            {
              id: `e-${Date.now()}`,
              role: "error",
              text: err instanceof Error ? err.message : "Imeshindikana kutafsiri sauti.",
            },
          ]);
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "error", text: "Ruhusa ya microphone imekataliwa." },
      ]);
    }
  }

  return (
    <div
      className={`fixed right-3 z-[950] flex flex-col items-end gap-2 transition-all duration-300 md:right-5 ${
        drawerOpen ? "bottom-[260px] md:bottom-5" : "bottom-[164px] md:bottom-5"
      }`}
    >
      {open && (
        <section
          aria-label="M-SNAP AI Campus Assistant"
          className="flex h-[min(560px,calc(100vh-140px))] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-float"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 bg-brand-primary px-4 py-3 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-brand-secondary" />
                <h2 className="truncate font-heading text-sm font-bold">M-SNAP AI Assistant</h2>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-200">
                {status?.configured
                  ? `Live · ${status.model}`
                  : "Weka GEMINI_API_KEY kwenye backend/.env"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetConversation}
                title="Mazungumzo mapya"
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/15 hover:text-white"
              >
                Mpya
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Funga Msaidizi AI"
                className="rounded-lg p-1.5 text-slate-200 transition hover:bg-white/15 hover:text-white"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-sm bg-brand-primary text-white"
                      : m.role === "error"
                      ? "rounded-bl-sm border border-red-200 bg-red-50 text-red-700"
                      : "rounded-bl-sm border border-slate-200 bg-white text-slate-800 shadow-sm"
                  }`}
                >
                  {m.text}
                </div>

                {m.toolsUsed && m.toolsUsed.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 px-1">
                    {Array.from(new Set(m.toolsUsed)).map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700"
                      >
                        {t.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                )}

                {m.route && (
                  <button
                    type="button"
                    onClick={() => onRouteFound(m.route!, m.locations || [])}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M3 12h18M13 6l6 6-6 6" />
                    </svg>
                    Njia: {formatMeters(m.route.total_distance)} · {formatTime(m.route.total_estimated_time)}
                  </button>
                )}

                {m.locations && m.locations.length > 0 && (
                  <div className="mt-2 flex w-full max-w-[92%] flex-col gap-1.5">
                    {m.locations.slice(0, 4).map((loc) => (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => onSelectLocation(loc)}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs transition hover:border-brand-teal hover:bg-sky-50/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-brand-primary">{loc.name}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {loc.buildingName || "MUST"} {loc.floorName ? `· ${loc.floorName}` : ""}
                          </p>
                        </div>
                        <span className="flex-none rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Onyesha
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500 shadow-sm">
                  Inatafuta taarifa za kampasi...
                </div>
              </div>
            )}

            {messages.length <= 1 && !loading && (
              <div className="pt-1">
                <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Mifano
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => submitMessage(prompt)}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-brand-teal hover:text-brand-primary"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitMessage(input);
            }}
            className="flex items-center gap-1.5 border-t border-slate-200 bg-white p-2.5"
          >
            <button
              type="button"
              onClick={toggleVoiceRecording}
              disabled={transcribing || loading}
              title={recording ? "Acha kurekodi" : "Ongea (Swahili/English)"}
              aria-label={recording ? "Stop voice recording" : "Record voice query"}
              className={`grid h-10 w-10 flex-none place-items-center rounded-xl border transition ${
                recording
                  ? "animate-pulse border-red-300 bg-red-500 text-white"
                  : "border-slate-200 bg-slate-50 text-brand-primary hover:bg-slate-100"
              } disabled:opacity-50`}
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />
              </svg>
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                recording
                  ? "Inarekodi... bonyeza mic kumaliza"
                  : transcribing
                  ? "Inatafsiri sauti..."
                  : "Uliza kuhusu jengo au njia..."
              }
              disabled={loading || transcribing}
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-sky-300 focus:bg-white focus:ring-2 focus:ring-sky-100 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading || transcribing}
              aria-label="Send message"
              className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-brand-secondary text-slate-900 transition hover:brightness-95 disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="m22 2-7 20-4-9-9-4Z" />
                <path d="M22 2 11 13" />
              </svg>
            </button>
          </form>
        </section>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-full bg-brand-primary px-4 py-3 text-sm font-bold text-white shadow-float transition hover:scale-[1.02] hover:opacity-95"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
        </svg>
        <span>{open ? "Funga AI" : "Msaidizi AI"}</span>
      </button>
    </div>
  );
}
