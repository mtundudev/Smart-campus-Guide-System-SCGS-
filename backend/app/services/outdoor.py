"""Phase 7 outdoor routing via an external walking provider.

The provider is selected by env (ROUTING_PROVIDER=osrm|openrouteservice).
Honesty rules (Spec §9):
- No provider configured  -> 503 (route unavailable), never a straight line.
- Provider unreachable/error -> 503.
- Provider finds no route   -> 404.
Haversine is used ONLY for the nearest-building lookup, never as a route.
"""

import logging

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.building import Building
from app.models.room import Room
from app.models.user import User
from app.routers.map import _distance_meters, _estimate_walk_time_seconds
from app.schemas.outdoor import OutdoorRouteRequest
from app.models.history import NavigationKind
from app.services.access import can_view_room
from app.services.history import record_navigation
from app.services.tenancy import get_campus_or_404

logger = logging.getLogger("scgs.outdoor")

_UNAVAILABLE = HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="outdoor routing is unavailable")
_NO_ROUTE = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="no walking route found")


def _request_json(method: str, url: str, **kwargs):
    """Single HTTP seam (monkeypatched in tests). Raises 503 on transport/HTTP errors."""
    try:
        with httpx.Client(timeout=settings.ROUTING_TIMEOUT_SECONDS) as client:
            response = client.request(method, url, **kwargs)
            response.raise_for_status()
            return response.json()
    except Exception as exc:
        logger.warning("Routing provider request failed (%s %s): %s", method, url, exc)
        raise _UNAVAILABLE from exc


def _osrm_route(base: str, start: tuple[float, float], end: tuple[float, float]) -> dict:
    url = f"{base.rstrip('/')}/route/v1/foot/{start[1]},{start[0]};{end[1]},{end[0]}"
    payload = _request_json("GET", url, params={"overview": "full", "geometries": "geojson", "steps": "true"})
    routes = payload.get("routes") or []
    if payload.get("code") != "Ok" or not routes:
        raise _NO_ROUTE
    route = routes[0]
    steps = []
    for leg in route.get("legs", []):
        for step in leg.get("steps", []):
            maneuver = step.get("maneuver") or {}
            steps.append(
                {
                    "instruction": maneuver.get("instruction") or step.get("name") or None,
                    "distance_m": step.get("distance"),
                    "duration_seconds": step.get("duration"),
                }
            )
    return {
        "distance_m": float(route["distance"]),
        "duration_seconds": float(route["duration"]),
        "coordinates": [[float(lng), float(lat)] for lng, lat in route["geometry"]["coordinates"]],
        "steps": steps,
    }


def _ors_route(base: str, start: tuple[float, float], end: tuple[float, float]) -> dict:
    if not settings.ROUTING_API_KEY.strip():
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="routing provider is not configured (missing API key)")
    url = f"{base.rstrip('/')}/v2/directions/foot-walking"
    payload = _request_json(
        "POST",
        url,
        headers={"Authorization": settings.ROUTING_API_KEY, "Content-Type": "application/json"},
        json={"start": [start[1], start[0]], "end": [end[1], end[0]]},
    )
    routes = payload.get("routes") or []
    if not routes:
        raise _NO_ROUTE
    route = routes[0]
    summary = route.get("summary") or {}
    steps = []
    for segment in route.get("segments", []):
        for step in segment.get("steps", []):
            steps.append(
                {
                    "instruction": step.get("instruction"),
                    "distance_m": step.get("distance"),
                    "duration_seconds": step.get("duration"),
                }
            )
    return {
        "distance_m": float(summary["distance"]),
        "duration_seconds": float(summary["duration"]),
        "coordinates": [[float(lng), float(lat)] for lng, lat in route["geometry"]["coordinates"]],
        "steps": steps,
    }


def _resolve_destination(db: Session, viewer: User | None, campus_id: int, data: OutdoorRouteRequest) -> tuple[tuple[float, float], str]:
    choices = [
        data.to_room_id is not None,
        data.to_building_id is not None,
        data.to_latitude is not None and data.to_longitude is not None,
    ]
    if sum(choices) != 1:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="provide exactly one destination: to_room_id, to_building_id, or to_latitude+to_longitude",
        )
    if data.to_latitude is not None and data.to_longitude is not None and sum(choices) == 1 and data.to_room_id is None and data.to_building_id is None:
        return (data.to_latitude, data.to_longitude), "Custom destination"

    if data.to_building_id is not None:
        building = db.query(Building).filter(Building.id == data.to_building_id, Building.campus_id == campus_id).first()
        if not building:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="building not found")
        if building.latitude is None or building.longitude is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="building has no coordinates configured")
        return (building.latitude, building.longitude), building.building_name or building.building_code

    room = db.query(Room).filter(Room.id == data.to_room_id).first()
    if not room or not can_view_room(db, viewer, room):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="room not found")
    building = room.floor.building if room.floor else None
    if not building or building.campus_id != campus_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="room not found")
    if building.latitude is None or building.longitude is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="building has no coordinates configured")
    return (building.latitude, building.longitude), f"{room.room_name} ({building.building_name or building.building_code})"


def calculate_outdoor_route(db: Session, viewer: User | None, campus_id: int, data: OutdoorRouteRequest) -> dict:
    get_campus_or_404(db, campus_id)
    destination, label = _resolve_destination(db, viewer, campus_id, data)
    start = (data.from_latitude, data.from_longitude)

    provider = settings.ROUTING_PROVIDER.strip().lower()
    base = settings.ROUTING_BASE_URL.strip()
    if provider == "osrm" and base:
        result = _osrm_route(base, start, destination)
    elif provider == "openrouteservice" and base:
        result = _ors_route(base, start, destination)
    else:
        raise _UNAVAILABLE

    record_navigation(
        db, viewer, campus_id, NavigationKind.outdoor, label,
        result["distance_m"], result["duration_seconds"],
    )
    return {
        "provider": provider,
        "distance_m": result["distance_m"],
        "duration_seconds": result["duration_seconds"],
        "geometry": {"type": "LineString", "coordinates": result["coordinates"]},
        "destination_label": label,
        "steps": result["steps"],
    }


def nearest_building(db: Session, campus_id: int, latitude: float, longitude: float) -> dict:
    get_campus_or_404(db, campus_id)
    buildings = (
        db.query(Building)
        .filter(Building.campus_id == campus_id, Building.latitude.isnot(None), Building.longitude.isnot(None))
        .all()
    )
    if not buildings:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="no buildings with coordinates on this campus")
    nearest = min(buildings, key=lambda b: _distance_meters(latitude, longitude, b.latitude, b.longitude))
    distance = _distance_meters(latitude, longitude, nearest.latitude, nearest.longitude)
    return {
        "building_id": nearest.id,
        "building_name": nearest.building_name,
        "building_code": nearest.building_code,
        "latitude": nearest.latitude,
        "longitude": nearest.longitude,
        "distance_m": distance,
        "estimated_walk_time_seconds": _estimate_walk_time_seconds(distance),
    }
