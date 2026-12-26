# SMART CAMPUS COMPASS — Security

Implemented today vs planned per phase (Spec §18). Rule: authorization is enforced
in the backend on every request; the frontend is never trusted (Spec §8, §20.14).

## Implemented (verified in code)

- Passwords: bcrypt via `Hash` (`backend/app/core/security.py`), 72-byte cap, never plaintext.
- JWT: HS256 access tokens, 30-min expiry (`ACCESS_TOKEN_EXPIRE_MINUTES`), `sub` = user id,
  inactive accounts rejected (403).
- Route guards: `require_admin` on all legacy CRUD writes + user listing/deletion;
  `get_current_user` on profile endpoints. Public reads remain intentionally public in the
  single-campus legacy app — this changes with classifications in Phase 4.
- Rate limiting: login attempts (`LOGIN_RATE_LIMIT_*`) and AI endpoints, in-memory limiter.
- Secrets via environment: `backend/.env` (untracked) + `.env.example`; settings fail
  closed if `DATABASE_URL`/`SECRET_KEY` are missing (`core/config.py`).
- Upload guard (AI transcribe): mime allow-list + 5 MB cap. File-upload validation
  generalizes to floor plans in Phase 5.
- CORS: explicit origin allow-list from env (wildcards only if configured).
- Audit log model exists (`audits`); writes are partial today — campus-scoped auditing
  completes in Phase 3.

## Implemented in Phase 2 (`/api/v1/auth`)

- Refresh-token rotation with reuse detection: presenting a revoked token revokes
  its whole family (`services/auth.refresh_v1`); password reset revokes all sessions.
- Email verification + password-reset tokens: single-use, expiring, SHA-256 hashed
  at rest; previous unconsumed tokens invalidated when a new one is issued.
  Mail goes through configurable SMTP (`services/email.py`); when SMTP is not
  configured the send is logged as disabled — never faked. Forgot-password always
  returns the same generic response (no account enumeration).
- Registration never creates admins; declared STUDENT/STAFF/VISITOR type grants no
  protected access by itself (membership gating arrives Phase 3).

## Implemented in Phase 3 (tenancy)

- `is_super_admin` flag (+ legacy `role=ADMIN` compatibility shim, removed when the
  legacy role retires); only super admins create universities/campuses and campus
  admin accounts.
- Campus admins act only on campuses where they hold an APPROVED `CAMPUS_ADMIN`
  membership; cross-campus reads/writes of memberships and campus data return 403.
- STUDENT/STAFF membership approval requires a verified email; self-service
  membership requests cannot ask for `CAMPUS_ADMIN`; users cannot approve themselves.
- Tenant isolation covers universities/campuses/memberships (Phase 3) and, since
  Phase 4, buildings/floors/rooms: classification visibility is computed from the
  caller's approved membership role and applied in SQL (`services/access.py`) —
  PUBLIC for visitors/anonymous, +STUDENT_STAFF for approved students,
  +STAFF_ONLY for approved staff, all for the campus's own admins/super admins.
  Non-visible rooms return 404 on detail (existence hidden) and are filtered from
  lists; legacy public surfaces (`/Map/*`, `/Room` reads, AI location tools)
  expose PUBLIC rooms only.

## Planned (phase-gated)

| Control | Phase |
|---|---|
| Apply the same pre-authorization filtering to smart search + indoor/outdoor routes | 6–8 |
| Tenant isolation: membership checks on every campus-scoped query; 403 without leaking existence | 3 |
| Location classifications (`PUBLIC/STUDENT_STAFF/STAFF_ONLY/RESTRICTED`) filtered in SQL before serialization | 4 |
| Upload hardening: extension+mime+magic-byte checks, size caps, randomized storage paths, PDF rendering sandbox | 5 |
| QR tokens: opaque payload, hashed at rest, revocable/regenerable, scan auditing + rate limiting on resolve | 6 |
| — (done Phase 8: search/suggestions apply the same pre-authorization filtering as room reads) | 8 |

## Implemented in Phase 6 (indoor)

- QR checkpoint tokens: opaque payload, SHA-256 hashed at rest, one live token per
  QR node; regenerate replaces immediately, revoke kills resolution; bad/revoked
  tokens return a generic 404; resolve + route endpoints are rate-limited and
  require an approved campus membership (or manager). Scans stamp
  `last_scanned_at`.
- Indoor destinations enforce the same classification visibility as room reads
  (hidden rooms → 404, even inside route requests).

## Operational notes

- Rotate any credential ever committed or shared; the seeded admin password in
  `.env.example` (`ChangeMeNow!123`) is a local-dev placeholder and **must** be
  changed via env before any real deployment.
- docker-compose credentials are parametrized by `POSTGRES_*` env vars (Phase 1);
  defaults exist only for local development convenience.
- Tokens/passwords are never logged; unhandled exceptions return a generic 500
  (`backend/app/main.py`) while details go to server logs.
