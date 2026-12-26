# SMART CAMPUS COMPASS — Architecture

Modular monolith (Spec §20.14): one FastAPI backend, one frontend, PostgreSQL+PostGIS.
No microservices for the MVP.

```
┌──────────────────────────── Frontend (frontend/, Vite + React/TS + Tailwind + Leaflet; legacy Next.js retired) ──────────────┐
│  / (onboarding)   /map (outdoor + indoor nav)   /login /register   /admin (campus/super-admin)   QR scanner (Phase 6)        │
└──────────────────────────────────────────────▲───────────────────────────────────────────────────────────────────────────────┘
                                  REST/JSON (Authorization: Bearer <JWT>)
┌──────────────────────────────────────────────┴───────────────────────────────────────────────────────────────────────────────┐
│  FastAPI backend (backend/app/)                                                                                                │
│    routers/   HTTP layer only — validation, status codes, auth dependencies          (/api/v1/* target, legacy kept §Migration)│
│    services/  business logic — auth, tenancy, access control, search, routing         (indoor Dijkstra/A*, outdoor OSRM client) │
│    models/    SQLAlchemy 2.0 declarative models · schemas/ Pydantic v2 DTOs           repositories where queries grow complex   │
│    core/      config (env), database/session, security (JWT/bcrypt), rate limiting, audit                                        │
└──────────────────────────────────────────────┬───────────────────────────────────────────────────────────────────────────────┘
                                SQLAlchemy 2.0 + Alembic
┌──────────────────────────────────────────────▼───────────────────────────────────────────────────────────────────────────────┐
│  PostgreSQL 16 + PostGIS 3.x     universities·campuses·memberships·buildings·floors·rooms·floor_plans·qr_checkpoints·        │
│                                  navigation_nodes/edges·favorites·history·tokens·audit_log                                     │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
        External (Phase-gated, config via env, graceful 503/error when absent — never faked):
        OSRM/OpenRouteService (outdoor walking) · SMTP (verification/reset mail) · Gemini AI assistant (existing, optional)
```

## Current state (audited 2026-12-25) vs target

| Area | Exists today | Target (phase) |
|---|---|---|
| Backend | FastAPI, layered routers/services/models/schemas, `/health`+`/ready`, CORS, global error handlers (`backend/app/main.py`) | Keep; add `/api/v1` modules per phase |
| DB | PostgreSQL via docker-compose, Alembic chain `a1b2c3d4e5f6…c8d9e0f1a2b3`, Float lat/lng, legacy `Column` style | PostGIS image + extension **(Phase 1, done below)**; geometry/GiST + SQLAlchemy 2.0 style during Phase 3–4 schema rebuild |
| Auth | Register/login, bcrypt, JWT 30 min, `require_admin` on writes (`core/security.py`) | Refresh rotation, verification, reset, memberships (Phase 2–3) |
| Tenancy | None — single campus, global `ADMIN` role | University/Campus/Membership + tenant isolation (Phase 3) |
| Locations | Building→Floor→Room→Location(1:1 room), public reads | Classification-based access filtering (Phase 4) |
| Outdoor nav | Dijkstra over admin-entered `Route` edges; Haversine nearest (`routers/map.py`) | OSRM/ORS walking routes; Haversine only for nearest (Phase 7) |
| Indoor nav | None (no floor plans, QR, node graph) | Floor plans + nodes/edges + QR + Dijkstra/A* (Phases 5–6) |
| Search | `ILIKE` substring (`/Map/search`) | FTS + trigram, ranking, suggestions (Phase 8) |
| Frontend | Vite app: landing/auth, dashboard, campuses, search, Leaflet map, indoor viewer, profile, campus/super-admin pages (frontend Phases 1–9; legacy Next.js retired after live verification). Hardcoded demo data exists only in the retired app. | — |
| AI | Gemini tool-calling assistant + voice transcription (optional, key-gated) | Retained as optional feature; must respect new access control when it queries locations |

## Migration strategy (incremental, no big-bang rewrite — Spec §22.3)

1. Legacy capitalized routes (`/Map`, `/Building`, `/Auth`, …) stay functional until
   their `/api/v1` replacement ships; frontend `lib/api.ts` is migrated module by
   module. New code is written only against `/api/v1`.
2. Schema evolution is additive-first Alembic migrations: new tenant tables →
   backfill MUST as the first `University`/`Campus` → add `campus_id` + classification
   columns → only then enforce NOT NULL / drop legacy shape.
3. SQLite is used only by the pytest suite (`tests/conftest.py`); PostGIS migrations
   must no-op on non-PostgreSQL dialects so tests keep working, while production
   behaviour is verified against docker-compose Postgres.

## Key decisions & risks

- **PostGIS:** compose `db` moves to `postgis/postgis:16-3.4` (Phase 1). Existing
  `pgdata` volume remains compatible (same Postgres major). Geometry columns and
  GiST indexes arrive with the Phase 3/4 schema (needs `GeoAlchemy2` then).
- **OSRM walking profile:** public OSRM servers don't offer a dependable foot
  profile; Phase 7 decision = self-hosted OSRM with foot profile **or**
  OpenRouteService, selected by `OSRM_BASE_URL`/`ROUTING_PROVIDER` env. Until then,
  outdoor routes keep using the curated on-campus graph rather than a straight line.
- **Indoor graph quality:** routing correctness depends on admin-configured nodes/
  edges and normalized marker coordinates; upload alone never implies navigability.
- **Known existing issue:** `FRONTEND_DIR` in `core/config.py` points at a
  nonexistent `frontend/` (real app is `frontend-next/`, which is not a static
  export) — the backend static mount is inert; leave until a deployment decision.
- **Vendor drift:** Gemini model defaults in `.env.example`
  (`gemini-helium`, `gemini-transcribe-1`) are unverified placeholders — validate
  before enabling AI in production.
