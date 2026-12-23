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

## Docker (local Postgres)
From repo root:
```bash
docker compose up --build
```
Then run migrations/seed inside backend container as needed.

## Notes
- Do not commit `backend/.env`.
- Rotate DB/SECRET credentials if they were exposed.
- Admin is seeded via `ADMIN_*` env vars (`python -m app.scripts.seed_admin`).
