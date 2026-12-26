# Backend (FastAPI) - Quick Run

## Local (recommended)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill real values
alembic upgrade head
python -m app.scripts.seed_admin
uvicorn app.main:app --reload
```

## Useful endpoints
- `GET /health` - app liveness
- `GET /ready` - app + DB readiness
- `GET /docs` - Swagger UI
- `GET /Map/location` - map locations
- `GET /Map/search?q=...` - search
- `GET /Map/route?start_id=1&end_id=2` - navigation

## Docker (full stack: PostGIS + backend + frontend)
From repo root:
```bash
docker compose up -d --build
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend python -m app.scripts.seed_admin
docker compose run --rm backend python -m app.scripts.seed_tenant
```
Frontend at http://localhost:3000, API at http://localhost:8000/docs.
See `docs/smart-campus-compass/DEPLOYMENT.md` for the full runbook.

## Notes
- Do not commit `backend/.env`.
- Rotate DB/SECRET credentials if they were exposed.
- Admin is seeded via `ADMIN_*` env vars (`python -m app.scripts.seed_admin`).
