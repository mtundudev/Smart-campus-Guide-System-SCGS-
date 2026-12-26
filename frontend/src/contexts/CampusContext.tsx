import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

const UNIVERSITY_KEY = "scc_university_id";
const CAMPUS_KEY = "scc_campus_id";

interface CampusContextValue {
  universityId: string;
  campusId: string;
  setUniversityId: (value: string) => void;
  setCampusId: (value: string) => void;
}

const CampusContext = createContext<CampusContextValue | null>(null);

/**
 * Shared university/campus selection (top bar + dashboard), persisted locally.
 * Pages with their own campus pickers (Map/Search/Indoor) keep local state;
 * this context is the dashboard/global selection source of truth.
 */
export function CampusProvider({ children }: { children: ReactNode }) {
  const [universityId, setUniversityIdState] = useState<string>(() => localStorage.getItem(UNIVERSITY_KEY) ?? "");
  const [campusId, setCampusIdState] = useState<string>(() => localStorage.getItem(CAMPUS_KEY) ?? "");

  const setUniversityId = useCallback((value: string) => {
    if (value) localStorage.setItem(UNIVERSITY_KEY, value);
    else localStorage.removeItem(UNIVERSITY_KEY);
    setUniversityIdState(value);
  }, []);

  const setCampusId = useCallback((value: string) => {
    if (value) localStorage.setItem(CAMPUS_KEY, value);
    else localStorage.removeItem(CAMPUS_KEY);
    setCampusIdState(value);
  }, []);

  const value = useMemo<CampusContextValue>(
    () => ({ universityId, campusId, setUniversityId, setCampusId }),
    [universityId, campusId, setUniversityId, setCampusId],
  );

  return <CampusContext.Provider value={value}>{children}</CampusContext.Provider>;
}

export function useCampus(): CampusContextValue {
  const ctx = useContext(CampusContext);
  if (!ctx) throw new Error("useCampus must be used within CampusProvider");
  return ctx;
}
