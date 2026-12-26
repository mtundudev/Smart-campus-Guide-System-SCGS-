# Smart Campus Compass — documentation set

Refinement of the existing SCGS codebase toward the Master Project Specification
(multi-university, tenant-isolated, outdoor + indoor QR navigation).

| Doc | Contents |
|---|---|
| [SRS.md](SRS.md) | Requirements distilled from the master spec; roles; documented deviations/assumptions |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, current-vs-target audit, migration strategy, key risks |
| [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | Target PostgreSQL/PostGIS schema, membership & classification model, legacy migration path |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | Target `/api/v1` surface by phase + legacy routes kept during migration |
| [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) | Phase 0–10 plan with exit criteria and approval gates |
| [SECURITY.md](SECURITY.md) | Controls implemented today vs phase-gated controls |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Deployment runbook: services, env, production checklist, updates, troubleshooting |

Current phase: **Backend Phases 1–10 complete; Vite frontend Phases 1–9 complete** (legacy Next.js frontend retired after live verification — see `frontend-next/LEGACY_NOTICE.md`). See [DEPLOYMENT.md](DEPLOYMENT.md) for the runbook and first-host verification steps.
Run/setup instructions: root `README.md` (legacy proposal, kept for history) and
`backend/README_BACKEND.md` (accurate quick-run). Env template: `backend/.env.example`.
