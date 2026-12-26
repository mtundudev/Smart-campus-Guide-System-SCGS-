"""Phase 8 smart search service.

Authorization first: the classification filter (services.access) is applied
in SQL before any text matching, so unauthorized rooms can never appear,
rank, or leak through suggestions (Spec §8, §13).

Ranking is dialect-aware:
- PostgreSQL: full-text (tsvector/websearch_to_tsquery) + pg_trgm similarity,
  backed by GIN trigram indexes (migration d0e1... -> e1f2...).
- Other dialects (SQLite test suite): equivalent Python scoring with
  difflib-based typo tolerance over the authorized, filtered set.
Both paths return the same response shape.
"""

from difflib import SequenceMatcher

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.building import Building
from app.models.floor import Floor
from app.models.room import AccessClassification, Room
from app.models.user import User
from app.services.access import visible_classifications

# Above this, a token fuzzy match beats noise like "lab" ~ "library" (ratio
# 0.60 -> 27) while real typos ("enginering" ~ "engineering", ~38) still pass.
_SCORE_THRESHOLD = 30.0


def _base_query(db: Session, viewer: User | None, campus_id: int, *, room_type: str | None, building_id: int | None, floor_id: int | None, classification: AccessClassification | None):
    allowed = visible_classifications(db, viewer, campus_id)
    if classification is not None:
        allowed = allowed & {classification}
    query = (
        db.query(Room, Building, Floor)
        .join(Floor, Room.floor_id == Floor.id)
        .join(Building, Floor.building_id == Building.id)
        .filter(Building.campus_id == campus_id, Room.access_classification.in_(sorted(allowed, key=lambda c: c.value)))
    )
    if room_type:
        query = query.filter(Room.room_type.ilike(f"%{room_type.strip()}%"))
    if building_id is not None:
        query = query.filter(Building.id == building_id)
    if floor_id is not None:
        query = query.filter(Floor.id == floor_id)
    return query


def _item(room: Room, building: Building | None, floor: Floor | None, score: float) -> dict:
    return {
        "room_id": room.id,
        "room_name": room.room_name,
        "room_number": room.room_number,
        "room_type": room.room_type,
        "access_classification": room.access_classification,
        "building_id": building.id if building else None,
        "building_name": building.building_name if building else None,
        "building_code": building.building_code if building else None,
        "floor_id": floor.id if floor else None,
        "floor_name": floor.floor_name if floor else None,
        "floor_number": floor.floor_number if floor else None,
        "score": float(score),
    }


def _fuzzy_score(query_text: str, room: Room, building: Building | None, floor: Floor | None) -> float:
    q = query_text.strip().lower()
    fields = [
        room.room_name or "",
        room.room_type or "",
        str(room.room_number),
        (building.building_name or "") if building else "",
        (building.building_code or "") if building else "",
        (floor.floor_name or "") if floor else "",
    ]
    best = 0.0
    for field in fields:
        value = field.lower()
        if not value:
            continue
        if value == q:
            score = 100.0
        elif value.startswith(q):
            score = 80.0
        elif q in value:
            score = 60.0
        else:
            score = max(
                (SequenceMatcher(None, q, token).ratio() * 45.0 for token in value.split()),
                default=0.0,
            )
            score = max(score, SequenceMatcher(None, q, value).ratio() * 40.0)
        best = max(best, score)
    return best


def _search_postgres(db: Session, base_query, q: str, limit: int, offset: int) -> dict:
    tsv = func.to_tsvector(
        "simple",
        func.concat_ws(" ", Room.room_name, Room.room_type, Building.building_name, Building.building_code, Floor.floor_name),
    )
    tsq = func.websearch_to_tsquery("simple", q)
    similarity = func.similarity(Room.room_name, q)
    condition = or_(
        tsv.op("@@")(tsq),
        similarity > 0.1,
        Room.room_name.ilike(f"%{q}%"),
        Building.building_name.ilike(f"%{q}%"),
    )
    query = base_query.filter(condition)
    total = query.count()
    score_expr = func.ts_rank_cd(tsv, tsq) + similarity
    rows = query.add_columns(score_expr.label("score")).order_by(score_expr.desc(), Room.id).offset(offset).limit(limit).all()
    items = [_item(room, building, floor, score) for room, building, floor, score in rows]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def _search_generic(db: Session, base_query, q: str, limit: int, offset: int) -> dict:
    scored = []
    for room, building, floor in base_query.all():
        score = _fuzzy_score(q, room, building, floor)
        if score > _SCORE_THRESHOLD:
            scored.append((_item(room, building, floor, score), room))
    scored.sort(key=lambda pair: (-pair[0]["score"], pair[1].room_name.lower(), pair[1].id))
    total = len(scored)
    items = [item for item, _ in scored[offset : offset + limit]]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def search_rooms(
    db: Session,
    viewer: User | None,
    campus_id: int,
    q: str,
    *,
    room_type: str | None = None,
    building_id: int | None = None,
    floor_id: int | None = None,
    classification: AccessClassification | None = None,
    limit: int = 20,
    offset: int = 0,
) -> dict:
    base = _base_query(
        db, viewer, campus_id,
        room_type=room_type, building_id=building_id, floor_id=floor_id, classification=classification,
    )
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        return _search_postgres(db, base, q, limit, offset)
    return _search_generic(db, base, q, limit, offset)


def search_suggestions(db: Session, viewer: User | None, campus_id: int, q: str, limit: int = 8) -> list[dict]:
    base = _base_query(db, viewer, campus_id, room_type=None, building_id=None, floor_id=None, classification=None)
    term = q.strip().lower()
    matches = []
    for room, building, floor in base.all():
        name = room.room_name.lower()
        if term and (term in name or SequenceMatcher(None, term, name).ratio() > 0.75):
            matches.append((0 if name.startswith(term) else 1, len(name), room.id, room, building))
    matches.sort()
    return [
        {
            "room_id": room.id,
            "room_name": room.room_name,
            "building_name": building.building_name if building else None,
            "building_code": building.building_code if building else None,
        }
        for _, _, _, room, building in matches[:limit]
    ]
