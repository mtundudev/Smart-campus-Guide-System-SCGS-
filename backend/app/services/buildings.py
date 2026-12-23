from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.building import Building
from app.schemas.building import BuildingCreate, BuildingUpdate


def _not_found(id: int):
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"building with id {id} not found")


def create_building(data: BuildingCreate, db: Session) -> Building:
    if db.query(Building).filter(Building.building_name == data.building_name).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="building name already exists")
    if db.query(Building).filter(Building.building_code == data.building_code).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="building code already exists")

    building = Building(**data.model_dump())
    db.add(building)
    db.commit()
    db.refresh(building)
    return building


def show_all_buildings(db: Session, *, limit: int = 50, offset: int = 0) -> list[Building]:
    return db.query(Building).order_by(Building.id).offset(offset).limit(limit).all()


def show_building(id: int, db: Session) -> Building:
    building = db.query(Building).filter(Building.id == id).first()
    if not building:
        raise _not_found(id)
    return building


def Update_buiding_info(id: int, data: BuildingUpdate, db: Session) -> Building:
    building = show_building(id, db)
    updates = data.model_dump(exclude_unset=True)
    for field in ("building_name", "building_code"):
        value = updates.get(field)
        if value is not None:
            conflict = db.query(Building).filter(getattr(Building, field) == value, Building.id != id).first()
            if conflict:
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"building {field} already exists")
    for field, value in updates.items():
        if value is not None:
            setattr(building, field, value)

    db.commit()
    db.refresh(building)
    return building


def delete_building_info(id: int, db: Session) -> dict:
    building = show_building(id, db)
    db.delete(building)
    db.commit()
    return {"message": "building deleted successfully"}
