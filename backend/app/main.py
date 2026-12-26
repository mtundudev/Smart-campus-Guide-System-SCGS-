import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import FRONTEND_DIR, STATIC_DIR, settings
from app.routers import (
    admin,
    ai,
    auth,
    auth_v1,
    building,
    campus_info,
    campuses,
    dashboards,
    floor,
    floor_plans,
    health,
    indoor,
    location,
    map,
    memberships,
    outdoor,
    room,
    route,
    search,
    universities,
    user,
)

logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("scgs")

STATIC_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="Smart Campus Guide System",
    description="MUST campus location and navigation assistance",
    debug=settings.DEBUG,
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

app.include_router(health.router)
app.include_router(ai.router)
app.include_router(auth.router)
app.include_router(auth_v1.router)
app.include_router(universities.router)
app.include_router(campuses.router)
app.include_router(campus_info.router)
app.include_router(floor_plans.router)
app.include_router(floor_plans.edges_router)
app.include_router(indoor.qr_router)
app.include_router(indoor.checkpoint_router)
app.include_router(indoor.navigation_router)
app.include_router(outdoor.router)
app.include_router(search.router)
app.include_router(dashboards.me_router)
app.include_router(dashboards.admin_router)
app.include_router(dashboards.campus_admin_router)
app.include_router(memberships.router)
app.include_router(memberships.me_router)
app.include_router(admin.router)
app.include_router(user.router)
app.include_router(building.router)
app.include_router(floor.router)
app.include_router(room.router)
app.include_router(location.router)
app.include_router(route.router)
app.include_router(map.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=settings.CORS_ALLOW_CREDENTIALS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(exc.errors())})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "internal server error"})


# Serve frontend MVP (if present) at /app.
if FRONTEND_DIR.exists():
    app.mount("/app", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")

    @app.get("/", include_in_schema=False)
    def frontend_root():
        index = FRONTEND_DIR / "index.html"
        if index.exists():
            return FileResponse(index)
        return {"message": "SCGS API running. See /docs"}
else:
    @app.get("/", include_in_schema=False)
    def api_root():
        return {"message": "SCGS API running. See /docs"}
