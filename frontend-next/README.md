# SMART MUST Campus Location (Frontend)

Next.js (App Router) + TypeScript + Tailwind CSS + Leaflet frontend for MUST Smart Campus Navigation.

## Features implemented

- Full-screen campus map (Leaflet + OpenStreetMap)
- Search by building/room/office name or code
- Category chips filter (Madarasa, Ofisi, Maabara, Maktaba, Hostel, Chakula, ATM, Huduma)
- Building details bottom drawer
- "Pata Maelekezo" navigation action
- GPS permission requested only when user clicks:
  - `Tumia Location Yangu`, or
  - `Pata Maelekezo`
- Route request uses backend auto-start from GPS coords:
  - `GET /Map/route?latitude=<lat>&longitude=<lng>&end_id=<id>`
- Fallback demo MUST locations when backend has no location data yet

## 1) Run backend (FastAPI)

From repo root:

```bash
cd backend
# configure backend/.env (DB + SECRET_KEY) first
alembic upgrade head
python -m app.scripts.seed_admin
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend: `http://localhost:8000`  
Docs: `http://localhost:8000/docs`

## 2) Run frontend (Next.js)

```bash
cd frontend-next
npm install
# optional: copy .env.example to .env.local and adjust API URL
npm run dev
```

Frontend: `http://localhost:3000`

## Environment

`.env.local` (frontend-next):

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

## Important UX rule

User gives **location permission only**. No manual coordinates.  
Frontend sends GPS coords to backend; backend selects nearest start point automatically.

## Notes

- Geolocation works on `localhost` or HTTPS.
- For real routing, add MUST buildings/floors/rooms/locations/routes in backend DB.
- If DB has no locations, UI shows demo data so the interface still works.
