from collections import defaultdict
from math import asin, cos, radians, sin, sqrt
import heapq

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import String, cast, or_
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.models.building import Building
from app.models.floor import Floor
from app.models.location import Location
from app.models.room import AccessClassification, Room
from app.models.route import Route
from app.schemas.map import MapResponse, NearestLocationResponse
from app.schemas.route import NavigationResponse, RouteStep

router = APIRouter(prefix="/Map", tags=["Map"])


def _location_name(location: Location) -> str:
    room = location.room
    if not room:
        return f"Location {location.id}"
    parts = [room.room_name]
    if room.floor and room.floor.building and room.floor.building.building_name:
        parts.append(room.floor.building.building_name)
    return " - ".join(parts)


def _location_query(db: Session):
    # Legacy public map/AI surface: PUBLIC rooms only (Phase 4, Spec §8 —
    # restricted locations must not leak through public endpoints).
    # Authorized search/routing lands in Phases 7-8.
    return (
        db.query(Location)
        .options(selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building))
        .join(Room, Location.room_id == Room.id)
        .outerjoin(Floor, Room.floor_id == Floor.id)
        .outerjoin(Building, Floor.building_id == Building.id)
        .filter(Room.access_classification == AccessClassification.public)
    )


def _distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    # Haversine distance in meters.
    r = 6371000.0
    d_lat = radians(lat2 - lat1)
    d_lon = radians(lon2 - lon1)
    a = sin(d_lat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(d_lon / 2) ** 2
    return 2 * r * asin(sqrt(a))


def _estimate_walk_time_seconds(distance_meters: float) -> int:
    # Average walking speed ~1.4 m/s.
    return max(1, int(round(distance_meters / 1.4)))


def _route_graph(db: Session):
    adjacency = defaultdict(list)
    for route in db.query(Route).options(
        selectinload(Route.start_location).selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building),
        selectinload(Route.end_location).selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building),
    ).all():
        adjacency[route.start_location_id].append((route.end_location_id, route, False))
        adjacency[route.end_location_id].append((route.start_location_id, route, True))
    return adjacency


def _navigate_from_start(start: Location, end: Location, db: Session) -> NavigationResponse:
    if start.id == end.id:
        return NavigationResponse(
            start_location_id=start.id,
            end_location_id=end.id,
            start_name=_location_name(start),
            end_name=_location_name(end),
            steps=[],
            total_distance=0.0,
            total_estimated_time=0,
        )

    adjacency = _route_graph(db)
    best = {start.id: (0.0, 0)}
    previous = {}
    visited = set()
    heap = [(0.0, 0, start.id)]

    while heap:
        distance, time, node = heapq.heappop(heap)
        if node in visited:
            continue
        visited.add(node)
        if node == end.id:
            break
        for neighbour, route, reverse in adjacency[node]:
            if neighbour in visited:
                continue
            candidate = (distance + route.distance, time + route.estimated_time)
            if neighbour not in best or candidate < best[neighbour]:
                best[neighbour] = candidate
                previous[neighbour] = (node, route, reverse)
                heapq.heappush(heap, (candidate[0], candidate[1], neighbour))

    if end.id not in best:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="no route found between the given locations")

    steps = []
    node = end.id
    while node != start.id:
        parent, route, reverse = previous[node]
        from_id, to_id = (route.end_location_id, route.start_location_id) if reverse else (route.start_location_id, route.end_location_id)
        from_loc = route.end_location if reverse else route.start_location
        to_loc = route.start_location if reverse else route.end_location
        steps.append(
            RouteStep(
                route_id=route.id,
                from_location_id=from_id,
                to_location_id=to_id,
                from_name=_location_name(from_loc),
                to_name=_location_name(to_loc),
                distance=route.distance,
                estimated_time=route.estimated_time,
            )
        )
        node = parent
    steps.reverse()

    return NavigationResponse(
        start_location_id=start.id,
        end_location_id=end.id,
        start_name=_location_name(start),
        end_name=_location_name(end),
        steps=steps,
        total_distance=best[end.id][0],
        total_estimated_time=best[end.id][1],
    )


@router.get("/location", response_model=list[MapResponse])
def get_locations(
    q: str | None = Query(default=None, description="Search building, floor, room or room number"),
    building_id: int | None = None,
    indoor: bool | None = None,
    is_accessible: bool | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = _location_query(db)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Building.building_name.ilike(term),
                Building.building_code.ilike(term),
                Floor.floor_name.ilike(term),
                Room.room_name.ilike(term),
                Room.room_type.ilike(term),
                cast(Room.room_number, String).ilike(term),
            )
        )
    if building_id is not None:
        query = query.filter(Building.id == building_id)
    if indoor is not None:
        query = query.filter(Location.indoor == indoor)
    if is_accessible is not None:
        query = query.filter(Location.is_accessible == is_accessible)
    return query.order_by(Location.id).offset(offset).limit(limit).all()


@router.get("/search", response_model=list[MapResponse])
def search_locations(
    q: str = Query(min_length=1, description="Search term"),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return get_locations(q=q, limit=limit, offset=0, db=db)


@router.get("/nearest", response_model=NearestLocationResponse)
def nearest_location(
    latitude: float = Query(ge=-90, le=90),
    longitude: float = Query(ge=-180, le=180),
    indoor: bool | None = None,
    is_accessible: bool | None = None,
    db: Session = Depends(get_db),
):
    query = _location_query(db)
    if indoor is not None:
        query = query.filter(Location.indoor == indoor)
    if is_accessible is not None:
        query = query.filter(Location.is_accessible == is_accessible)
    locations = query.all()
    if not locations:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="no locations available")

    nearest = min(locations, key=lambda loc: _distance_meters(latitude, longitude, loc.latitude, loc.longitude))
    distance = _distance_meters(latitude, longitude, nearest.latitude, nearest.longitude)
    return NearestLocationResponse(
        location=nearest,
        distance_meters=distance,
        estimated_walk_time_seconds=_estimate_walk_time_seconds(distance),
    )


@router.get("/route", response_model=NavigationResponse)
def navigate(
    end_id: int,
    start_id: int | None = None,
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    # Smooth UX: frontend can send GPS coords (from browser location permission) and destination only.
    end = db.query(Location).options(selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building)).filter(Location.id == end_id).first()
    if not end:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"end location {end_id} not found")

    if start_id is None:
        if latitude is None or longitude is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="provide start_id or both latitude and longitude")
        nearest = nearest_location(latitude=latitude, longitude=longitude, db=db)
        start = db.query(Location).options(selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building)).filter(Location.id == nearest.location.id).first()
    else:
        start = db.query(Location).options(selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building)).filter(Location.id == start_id).first()

    if not start:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"start location {start_id} not found")

    return _navigate_from_start(start, end, db)
