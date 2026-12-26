# SMART CAMPUS COMPASS — Software Requirements Specification (SRS)

> Distilled from the Master Project Specification (user-provided, 22 sections).
> Target system: multi-university campus navigation. Initial deployment: MUST, Tanzania.
> Status: **Phase 1 (Foundation) in progress** — see `DEVELOPMENT_ROADMAP.md` for phase gates.

## 1. Purpose

Help students, staff and visitors locate buildings, offices, laboratories, lecture
rooms, libraries and other facilities; provide outdoor navigation (GPS + map) and
indoor navigation (floor plans + QR checkpoints), with location access control
enforced by the backend. One user account works across universities/campuses.

## 2. Users and roles (Spec §4–5)

| Role | Scope | Key permissions |
|---|---|---|
| Super Administrator | Platform | Manage universities/campuses, create campus admins, activate/deactivate, global settings, platform stats |
| Campus Administrator | One campus (tenant-isolated) | Campus info, buildings/floors/rooms, floor plans, QR checkpoints, navigation graph, campus users |
| Student | Member campuses | Search/navigate (outdoor + indoor), favorites, search/navigation history |
| Staff | Member campuses | As student + staff-authorized locations |
| Visitor | Public | Public homepage, search/navigate publicly accessible locations only |

**Membership rule (Spec §5):** registering as "Student/Staff" does **not** by itself
grant protected access. Privileges come from a campus-approved `CampusMembership`
(see `DATABASE_DESIGN.md`); until approved, a user has visitor-level access on that campus.

## 3. Functional requirements (by phase)

- **FR-AUTH (Phase 2):** registration (name, email, password, user type), login,
  email verification, JWT access + rotating refresh tokens, forgot/reset password
  (expiring, email-based), profile management, account deactivation. Admin accounts
  are never creatable via public registration.
- **FR-TENANT (Phase 3):** University → Campus → Building → Floor → Room hierarchy;
  user switches university/campus context without re-login; every campus-owned
  resource carries `campus_id`; tenant isolation enforced server-side.
- **FR-ACCESS (Phase 4):** every room/location has an access classification —
  `PUBLIC`, `STUDENT_STAFF`, `STAFF_ONLY`, `RESTRICTED`. Unauthorized locations
  must not appear in search results or any API response (Spec §8).
- **FR-INDOOR plans/graph (Phase 5):** upload PNG/JPG/PDF floor plans per floor;
  normalized (0–1) marker coordinates; admin-configured navigation nodes/edges
  (rooms, corridors, entrances, stairs, elevators, QR checkpoints).
- **FR-INDOOR nav (Phase 6):** QR scan → backend validates checkpoint token →
  resolves building/floor/node → Dijkstra/A* over node graph incl. multi-floor
  (stairs/elevators) and accessible-route preference. QR payloads contain only an
  opaque token; tokens revocable/regenerable.
- **FR-OUTDOOR (Phase 7):** browser GPS, OpenStreetMap/Leaflet display, real walking
  routes from a routing provider (OSRM/OpenRouteService) with distance + ETA.
  Straight-line distance is **not** a route; if routing is unavailable, return an
  error rather than inventing one (Spec §9). Haversine is only for "nearest" queries.
- **FR-SEARCH (Phase 8):** partial match + suggestions + typo tolerance (Postgres
  FTS + trigrams), filters, pagination, relevance ranking — authorization filters
  applied **before** results are returned.
- **FR-DASH (Phase 9):** role dashboards (user / campus admin / super admin) showing
  only authorized features.
- **FR-EXTRA (later phases):** favorites, recent searches, navigation history,
  emergency locations/exits, first-aid, operating hours, location feedback, offline
  floor plans (Spec §15) — implemented per phase, not all at once.

## 4. Non-functional requirements

Security (Spec §18): bcrypt-class password hashing, JWT expiry + refresh rotation,
expiring verification/reset tokens, rate limiting, input validation, tenant
isolation, validated file uploads, audit logging, secrets only via environment.
Quality (Spec §20): modular monolith, business logic in services (not route
handlers), SQLAlchemy 2.0 patterns, Pydantic validation, correct transactions,
tests per phase, no fake/hardcoded functionality presented as real.

## 5. Known deviations & assumptions (documented, per Spec §22)

1. **Frontend stack:** spec proposes Vite + React. Initially the existing **Next.js 14**
   app (`frontend-next/`) was kept; it has since been **retired** (frontend Phase 9, after
   live verification) and replaced by the Vite + React + TypeScript app in `frontend/`.
   The legacy source remains in git for reference (see `frontend-next/LEGACY_NOTICE.md`).
2. **Email delivery:** no SMTP provider is specified. Phase 2 assumes configurable
   SMTP via env vars (`SMTP_*`); tokens are stored/expiring regardless of provider.
3. **Membership verification:** mechanism unspecified → assume campus-admin-approved
   `CampusMembership` rows (role + status `PENDING/APPROVED/REJECTED/SUSPENDED`).
4. **OSRM walking:** public OSRM demo has no reliable foot profile → Phase 7 must
   either self-host OSRM (`OSRM_BASE_URL`) or use OpenRouteService; decision recorded
   in `ARCHITECTURE.md` at that phase.
5. **PDF floor plans:** Phase 5 converts PDF pages to images server-side (Poppler);
   raw PDF is never used directly for interactive mapping.
6. **Current app is the Phase-1 base, not the target:** existing single-campus schema
   (`Building→Floor→Room→Location`, capitalized legacy routes) is migrated
   incrementally; nothing is rewritten wholesale (see `ARCHITECTURE.md` §Migration).
