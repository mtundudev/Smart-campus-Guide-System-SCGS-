# Smart Campus Compass — Frontend (Vite)

React + TypeScript + Vite app (Compass frontend Phases 1–9). This app replaced
the legacy Next.js app in `../frontend-next/` (retired in Phase 9 after live
verification; see `../frontend-next/LEGACY_NOTICE.md`).

## Stack

React 18, TypeScript (strict), Vite 5, Tailwind CSS v4 (`@tailwindcss/vite`),
React Router 6, TanStack Query 5, Axios, React Hook Form + Zod,
Lucide icons. React Leaflet arrives with the map phase.

## Run

```bash
cp .env.example .env.local   # VITE_API_BASE_URL=http://localhost:8000/api/v1
npm install
npm run dev                  # http://localhost:5173
npm run typecheck
npm run build                # typecheck + production build to dist/
```

Backend must be running (`../backend`, port 8000) for login/register/dashboard
to work; the UI shows honest connection errors otherwise — no fake data.

## Structure

`src/components/{ui,layout,maps,navigation}`, `src/pages/{public,auth,student,staff,visitor,campus-admin,super-admin}`,
`src/features/*`, `src/hooks`, `src/services` (Axios client + API modules),
`src/contexts` (auth session), `src/routes` (guards), `src/schemas` (Zod),
`src/types`, `src/utils`, `src/styles` (design tokens).

## Internationalization & themes

- **i18n:** `src/locales/{en,sw}/translation.json` (368 keys, parity-checked) via
  i18next/react-i18next (`src/i18n`). Language switcher in the top bar / landing /
  auth pages; choice persists in `localStorage` (`scc_language`), no reload needed.
  All user-facing text goes through `t()` — add keys to both files for new strings.
- **Themes:** Light / Dark / System via `ThemeProvider` (`src/contexts/ThemeContext.tsx`),
  persisted in `localStorage` (`scc_theme`), applied pre-paint to avoid flashing.
  Dark mode remaps the slate/white Tailwind tokens under `.dark` centrally —
  components should keep using semantic slate/white classes (only `text-on-navy`
  is fixed-white for text on navy/accent surfaces).
