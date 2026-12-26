# SMART CAMPUS COMPASS — API Design

REST, versioned under `/api/v1` (target). Consistent errors: `{"detail": ...}`
(today) → standard envelope when the v1 router lands; pagination via
`?limit=&offset=` (today) → `{items,total,limit,offset}` in v1 list endpoints.
Auth: `Authorization: Bearer <access JWT>`; refresh via rotating cookie/token (Phase 2).
Every tenant-scoped endpoint takes/derives campus context and re-checks membership
server-side — authorization is never delegated to the frontend (Spec §8, §17).

## Target `/api/v1` surface (by phase)

| Module | Endpoints (sketch) | Phase |
|---|---|---|
| `auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /verify-email`, `POST /forgot-password`, `POST /reset-password`, `GET /me` | 2 |
| `users` | `GET/PATCH /users/me`, `POST /users/me/deactivate`, admin: list/approve memberships | 2–3 |
| `universities` | CRUD (super-admin write; read for authenticated) | 3 |
| `campuses` | CRUD (super-admin create; campus-admin scoped write) + `GET /users/me/campuses` context switch | 3 |
| `buildings/floors/rooms` | CRUD, campus-scoped + classification filter enforced server-side | 4 |
| `floor-plans` | `POST /floors/{id}/floor-plans` (upload PNG/JPG/PDF), `GET` rendered plan | 5 |
| `navigation` (graph admin) | node/edge CRUD per floor plan | 5 |
| `qr-checkpoints` | CRUD per node, `POST /resolve {token}` → building/floor/node (validates + audits) | 6 |
| `navigation` (routing) | `POST /indoor/route {from_node|qr_token|room_id, to_room_id, accessible}`; `GET /outdoor/route?from_ll&to_id` (OSRM/ORS) | 6–7 |
| `search` | `GET /search?q=&campus_id=&type=&page=` → ranked, **pre-authorized** results + `GET /search/suggestions` | 8 |
| `favorites`, history | `GET/POST/DELETE /favorites`, `GET /history/search`, `GET /history/navigation` | 8–9 |
| `admin` | super-admin: universities, campus-admin invites, platform stats; campus-admin: membership approval, classifications | 3, 9 |

## Legacy surface (kept working until replaced module-by-module)

Capitalized prefixes mounted in `backend/app/main.py`: `/health`, `/ready`,
`/Auth/*`, `/User/*`, `/Building/*`, `/Floor/*`, `/Room/*`, `/Location/*`,
`/Route/*`, `/Map/{location,search,nearest,route}`, `/AI/{status,chat,transcribe}`.
OpenAPI/Swagger stays at `/docs`. New features are **not** added here.

## Status-code conventions

201 created · 200 ok · 204 deleted · 400 validation · 401 unauthenticated ·
403 forbidden/tenant-isolated (never leak existence of another tenant's resources) ·
404 not found · 409 conflict (unique) · 413 upload too large · 415 bad file type ·
422 schema validation · 429 rate-limited · 502/503 upstream (routing/mail/AI) unavailable.
