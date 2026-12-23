from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.models.location import Location
from app.models.route import Route
from app.schemas.route import RouteCreate, RouteUpdate


def _not_found(id: int):
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"route with id {id} not found")


def _route_query(db: Session):
    return db.query(Route).options(
        selectinload(Route.start_location).selectinload(Location.room),
        selectinload(Route.end_location).selectinload(Location.room),
    )


def _ensure_location(location_id: int, db: Session) -> None:
    if not db.query(Location).filter(Location.id == location_id).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"location with id {location_id} not found")


def _ensure_pair(start_id: int, end_id: int, db: Session, exclude_id: int = None) -> None:
    if start_id == end_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="start and end locations must differ")
    _ensure_location(start_id, db)
    _ensure_location(end_id, db)
    query = db.query(Route).filter(
        ((Route.start_location_id == start_id) & (Route.end_location_id == end_id))
        | ((Route.start_location_id == end_id) & (Route.end_location_id == start_id))
    )
    if exclude_id is not None:
        query = query.filter(Route.id != exclude_id)
    if query.first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="route between these locations already exists")


def create_route(data: RouteCreate, db: Session) -> Route:
    _ensure_pair(data.start_location_id, data.end_location_id, db)
    route = Route(**data.model_dump())
    db.add(route)
    db.commit()
    return _route_query(db).filter(Route.id == route.id).first()


def show_all_routes(db: Session, *, limit: int = 50, offset: int = 0) -> list[Route]:
    return _route_query(db).order_by(Route.id).offset(offset).limit(limit).all()


def show_route(id: int, db: Session) -> Route:
    route = _route_query(db).filter(Route.id == id).first()
    if not route:
        raise _not_found(id)
    return route


def Update_route_info(id: int, data: RouteUpdate, db: Session) -> Route:
    route = db.query(Route).filter(Route.id == id).first()
    if not route:
        raise _not_found(id)
    updates = data.model_dump(exclude_unset=True)
    start_id = updates.get("start_location_id", route.start_location_id)
    end_id = updates.get("end_location_id", route.end_location_id)
    _ensure_pair(start_id, end_id, db, exclude_id=id)

    for field, value in updates.items():
        if value is not None:
            setattr(route, field, value)

    db.commit()
    return show_route(id, db)


def delete_route_info(id: int, db: Session) -> dict:
    route = db.query(Route).filter(Route.id == id).first()
    if not route:
        raise _not_found(id)
    db.delete(route)
    db.commit()
    return {"message": "route deleted successfully"}
