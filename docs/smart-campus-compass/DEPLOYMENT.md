# SMART CAMPUS COMPASS — Deployment Runbook (Phase 10)

## Services

| Service | Image/build | Port | Notes |
|---|---|---|---|
| `db` | `postgis/postgis:16-3.4` | 5432 | PostgreSQL 16 + PostGIS; data in `pgdata` volume |
| `backend` | `./backend` (python:3.12-slim) | 8000 | FastAPI; source-mounted at `./backend:/app` for local dev |
| `frontend-vite` | `./frontend` (node build → nginx) | 5173 | Vite production build (the Next.js `frontend` service was retired in frontend Phase 9) |

## Prerequisites

Docker + Compose v2, or locally: Python 3.12+, PostgreSQL 16+PostGIS, Node 20+.

## First deployment (Docker)

```bash
cp backend/.env.example backend/.env   # then edit real values (see checklist)
docker compose up -d --build
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend python -m app.scripts.seed_admin    # super admin from ADMIN_*
docker compose run --rm backend python -m app.scripts.seed_tenant   # first university/campus (MUST default)
```

Verify: `curl localhost:8000/health`, `curl localhost:8000/ready`, open
`http://localhost:5173` (frontend-vite) and `http://localhost:8000/docs` (API).

> The authoring environment for Phases 1–9 had no running Docker daemon / live
> Postgres, so migrations were verified on SQLite + `alembic heads`, and
> `docker compose config` was validated client-side. **First smoke test on the
> target host:** run the commands above, confirm `alembic upgrade head` completes
> on PostGIS (incl. `pg_trgm` index creation), then run one v1 search + one
> outdoor route to exercise the PostgreSQL FTS/trigram path.

## Environment variables (backend/.env)

Required: `DATABASE_URL`, `SECRET_KEY` (≥32 chars in production).
Auth: `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`,
`EMAIL_VERIFICATION_EXPIRE_MINUTES`, `PASSWORD_RESET_EXPIRE_MINUTES`,
`LOGIN_RATE_LIMIT_*`. Mail: `SMTP_HOST/PORT/USERNAME/PASSWORD/FROM_EMAIL/TLS`,
`FRONTEND_URL` (links in verification/reset emails).
Routing: `ROUTING_PROVIDER` (`osrm`|`openrouteservice`|empty),
`ROUTING_BASE_URL`, `ROUTING_API_KEY` (ORS only), `ROUTING_TIMEOUT_SECONDS`.
Uploads: `UPLOAD_DIR` (persist this in production!), `FLOOR_PLAN_MAX_MB`.
Admin seed: `ADMIN_EMAIL/PASSWORD/FULL_NAME`. CORS: `CORS_ORIGINS` (explicit list).
Frontend build: `VITE_API_BASE_URL` (**build-time**, baked into the JS
bundle — set it to the API's public origin *before* `docker compose build`).
Database (compose): `POSTGRES_DB/USER/PASSWORD`.
Optional AI: `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TRANSCRIBE_MODEL`
(validate model names against your Gemini project before enabling).

## Production checklist

- [ ] `APP_ENV=production` — startup **fails fast** on weak/placeholder
  `SECRET_KEY` (<32 chars), placeholder `ADMIN_PASSWORD`, `DEBUG=true`, or
  wildcard CORS with credentials (Phase 10 guards in `core/config.py`).
- [ ] Strong unique `SECRET_KEY` + `ADMIN_PASSWORD`; rotate anything ever shared.
- [ ] `CORS_ORIGINS` lists the real frontend origin(s) only.
- [ ] SMTP configured, or accept that verification/reset emails are logged-not-sent.
- [ ] Routing provider chosen deliberately: self-hosted OSRM **foot** profile
  (`ROUTING_BASE_URL=https://<host>/routed-foot`) or OpenRouteService foot-walking
  with API key. Unset = outdoor routes return honest 503s.
- [ ] `UPLOAD_DIR` on persistent storage; `pgdata` backed up.
- [ ] Serve over HTTPS (reverse proxy in front of 5173/8000); cookies/tokens assume it.
- [ ] Frontend rebuilt after changing `VITE_API_BASE_URL`.

## Updates

```bash
git pull
docker compose up -d --build
docker compose run --rm backend alembic upgrade head   # apply migrations before traffic
docker compose ps                                       # healthcheck status
```

## Tests (pre-deploy gate)

```bash
cd backend && python -m pytest tests -q        # full suite (SQLite)
cd ../frontend && npm run typecheck             # TS check; npm run build for a prod build proof
```

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Outdoor route 503 | `ROUTING_PROVIDER/BASE_URL` unset or provider down — by design, not a bug |
| PDF upload 503 | PyMuPDF missing in the image — rebuild backend (`requirements.txt` includes it) |
| AI endpoints 503 | `GEMINI_API_KEY` unset (assistant is optional) |
| Emails not arriving | `SMTP_*` unset → sends are logged as disabled in backend logs |
| Frontend calls wrong API origin | Rebuild with correct `VITE_API_BASE_URL` (baked at build time) |
| Login 401 loop | Token expired (30 min default) — log in again; check CORS origin matches |

## Legacy retirement plan (post-verification)

Legacy capitalized routes (`/Auth`, `/Building`, `/Map`, …) and the
`users.role` ADMIN shim remain functional during migration. The legacy
Next.js *frontend* was retired in frontend Phase 9 (source retained — see
`frontend-next/LEGACY_NOTICE.md`); its hardcoded demo buildings went with it.
Retire the remaining legacy items only after: (1) production tenant data is
seeded and verified, (2) the v1 dashboards/map flows are confirmed against
the live API, and
(3) no client traffic hits the legacy prefixes (check access logs). Then remove
in one cleanup change with the test suite re-run.
