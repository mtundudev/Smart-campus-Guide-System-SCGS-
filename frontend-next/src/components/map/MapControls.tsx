"use client";

type Props = {
  onLocate: () => void;
  onReset?: () => void;
};

export default function MapControls({ onLocate, onReset }: Props) {
  return (
    <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
      <button
        type="button"
        onClick={onLocate}
        title="My location"
        className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-brand-primary shadow-soft hover:bg-slate-50"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      </button>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          title="Reset view"
          className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-brand-primary shadow-soft hover:bg-slate-50"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" />
          </svg>
        </button>
      )}
    </div>
  );
}
