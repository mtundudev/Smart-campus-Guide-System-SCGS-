"""Phase 5 floor-plan service: validated uploads, PDF rendering, graph CRUD.

Uploading a plan never implies navigability (Spec §11): admins still place
room markers (rooms.plan_x/plan_y, Phase 4) and configure navigation
nodes/edges explicitly. Coordinates are normalized (0..1) so plans survive
resizing. PDFs are rendered (first page) to PNG for interactive display;
the source PDF is retained.
"""

import logging
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.building import Building
from app.models.floor import Floor
from app.models.floor_plan import FloorPlan, FloorPlanFileType, NavigationEdge, NavigationNode, NavigationNodeType
from app.models.room import Room
from app.models.user import User
from app.schemas.floor_plan import NavigationEdgeCreate, NavigationEdgeUpdate, NavigationNodeCreate, NavigationNodeUpdate
from app.services.campus_info import get_building_or_404, get_floor_or_404
from app.services.tenancy import assert_can_manage_campus, get_membership, is_super_admin
from app.models.tenancy import MembershipStatus

logger = logging.getLogger("scgs.floor_plans")

_PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
_JPEG_MAGIC = b"\xff\xd8\xff"
_PDF_MAGIC = b"%PDF-"
_EXT_TYPES = {".png": FloorPlanFileType.png, ".jpg": FloorPlanFileType.jpg, ".jpeg": FloorPlanFileType.jpg, ".pdf": FloorPlanFileType.pdf}
_MEDIA_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".pdf": "application/pdf"}


def _upload_root() -> Path:
    root = Path(settings.UPLOAD_DIR)
    root.mkdir(parents=True, exist_ok=True)
    return root


def _detect_type(filename: str, data: bytes) -> FloorPlanFileType:
    ext = Path(filename or "").suffix.lower()
    detected = _EXT_TYPES.get(ext)
    if detected is None:
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="unsupported file type; use PNG, JPG/JPEG or PDF")
    magic_ok = (
        (detected == FloorPlanFileType.png and data.startswith(_PNG_MAGIC))
        or (detected == FloorPlanFileType.jpg and data.startswith(_JPEG_MAGIC))
        or (detected == FloorPlanFileType.pdf and data.startswith(_PDF_MAGIC))
    )
    if not magic_ok:
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="file content does not match its extension")
    return detected


def _image_dimensions(path: Path) -> tuple[int, int]:
    from PIL import Image

    with Image.open(path) as image:
        return image.size


def render_pdf_first_page(pdf_path: Path, png_path: Path) -> tuple[int, int, int]:
    """Render page 1 of a PDF to PNG. Returns (width_px, height_px, page_count)."""
    try:
        import pymupdf as fitz  # PyMuPDF (fitz alias is deprecated upstream)
    except ImportError:
        try:
            import fitz  # older PyMuPDF releases
        except ImportError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="PDF rendering is unavailable on the server (PyMuPDF not installed); upload a PNG/JPG plan instead",
            ) from exc
    try:
        with fitz.open(pdf_path) as doc:
            page_count = doc.page_count
            pixmap = doc.load_page(0).get_pixmap(dpi=150)
            pixmap.save(png_path)
            return pixmap.width, pixmap.height, page_count
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("PDF rendering failed for %s", pdf_path)
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="could not render PDF floor plan") from exc


def assert_can_view_floor_plans(db: Session, user: User, campus_id: int) -> None:
    """Plan images: managers, or users with an APPROVED membership on the campus."""
    if is_super_admin(user):
        return
    membership = get_membership(db, user.id, campus_id)
    if membership and membership.status == MembershipStatus.approved:
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="not authorized to view floor plans for this campus")


def _floor_path(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, *, manage: bool) -> Floor:
    if manage:
        assert_can_manage_campus(db, user, campus_id)
    else:
        assert_can_view_floor_plans(db, user, campus_id)
    return get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id)


# --- Floor plans ------------------------------------------------------------


def create_floor_plan(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, upload: UploadFile) -> FloorPlan:
    floor = _floor_path(db, user, campus_id, building_id, floor_id, manage=True)
    data = upload.file.read()
    max_bytes = settings.FLOOR_PLAN_MAX_MB * 1024 * 1024
    if len(data) > max_bytes:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail=f"floor plan exceeds {settings.FLOOR_PLAN_MAX_MB} MB limit")
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="uploaded file is empty")
    file_type = _detect_type(upload.filename or "", data)

    root = _upload_root()
    stem = uuid.uuid4().hex
    source_path = root / f"{stem}{Path(upload.filename or '').suffix.lower()}"
    source_path.write_bytes(data)

    page_count = None
    if file_type == FloorPlanFileType.pdf:
        display_path = root / f"{stem}.png"
        width, height, page_count = render_pdf_first_page(source_path, display_path)
        stored_source = str(source_path)
    else:
        display_path = source_path
        stored_source = None
        try:
            width, height = _image_dimensions(display_path)
        except Exception as exc:
            source_path.unlink(missing_ok=True)
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="could not read image dimensions") from exc

    latest = db.query(FloorPlan).filter(FloorPlan.floor_id == floor.id).order_by(FloorPlan.version.desc()).first()
    plan = FloorPlan(
        floor_id=floor.id,
        file_type=file_type,
        file_path=str(display_path),
        source_path=stored_source,
        width_px=width,
        height_px=height,
        page_count=page_count,
        version=(latest.version + 1) if latest else 1,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return plan


def list_floor_plans(db: Session, user: User, campus_id: int, building_id: int, floor_id: int) -> list:
    floor = _floor_path(db, user, campus_id, building_id, floor_id, manage=False)
    return db.query(FloorPlan).filter(FloorPlan.floor_id == floor.id).order_by(FloorPlan.version).all()


def get_floor_plan_or_404(db: Session, campus_id: int, building_id: int, floor_id: int, plan_id: int, user: User, *, manage: bool) -> FloorPlan:
    floor = _floor_path(db, user, campus_id, building_id, floor_id, manage=manage)
    plan = db.query(FloorPlan).filter(FloorPlan.id == plan_id, FloorPlan.floor_id == floor.id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="floor plan not found")
    return plan


def delete_floor_plan(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, plan_id: int) -> None:
    plan = get_floor_plan_or_404(db, campus_id, building_id, floor_id, plan_id, user, manage=True)
    for stored in (plan.file_path, plan.source_path):
        if stored:
            Path(stored).unlink(missing_ok=True)
    db.delete(plan)
    db.commit()


def floor_plan_media_type(plan: FloorPlan) -> str:
    return _MEDIA_TYPES.get(Path(plan.file_path).suffix.lower(), "application/octet-stream")


# --- Navigation nodes --------------------------------------------------------


def _validate_node_room(db: Session, floor: Floor, node_type: NavigationNodeType, room_id: int | None) -> None:
    if node_type == NavigationNodeType.room and room_id is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="ROOM nodes require room_id")
    if room_id is not None:
        room = db.query(Room).filter(Room.id == room_id).first()
        if not room or room.floor_id != floor.id:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="room_id does not belong to this floor")


def create_node(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, data: NavigationNodeCreate) -> NavigationNode:
    floor = _floor_path(db, user, campus_id, building_id, floor_id, manage=True)
    _validate_node_room(db, floor, data.node_type, data.room_id)
    node = NavigationNode(floor_id=floor.id, **data.model_dump())
    db.add(node)
    db.commit()
    db.refresh(node)
    return node


def list_nodes(db: Session, user: User, campus_id: int, building_id: int, floor_id: int) -> list:
    floor = _floor_path(db, user, campus_id, building_id, floor_id, manage=False)
    return db.query(NavigationNode).filter(NavigationNode.floor_id == floor.id).order_by(NavigationNode.id).all()


def get_node_or_404(db: Session, floor: Floor, node_id: int) -> NavigationNode:
    node = db.query(NavigationNode).filter(NavigationNode.id == node_id, NavigationNode.floor_id == floor.id).first()
    if not node:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="navigation node not found")
    return node


def update_node(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, node_id: int, data: NavigationNodeUpdate) -> NavigationNode:
    floor = _floor_path(db, user, campus_id, building_id, floor_id, manage=True)
    node = get_node_or_404(db, floor, node_id)
    new_type = data.node_type or node.node_type
    new_room_id = data.room_id if data.room_id is not None else node.room_id
    _validate_node_room(db, floor, new_type, new_room_id)
    for field in ("node_type", "room_id", "x", "y", "label"):
        value = getattr(data, field)
        if value is not None:
            setattr(node, field, value)
    db.commit()
    db.refresh(node)
    return node


def delete_node(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, node_id: int) -> None:
    floor = _floor_path(db, user, campus_id, building_id, floor_id, manage=True)
    node = get_node_or_404(db, floor, node_id)
    db.delete(node)
    db.commit()


# --- Navigation edges --------------------------------------------------------


def _node_in_campus(db: Session, campus_id: int, node_id: int) -> NavigationNode:
    node = db.query(NavigationNode).filter(NavigationNode.id == node_id).first()
    if not node:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"navigation node {node_id} not found")
    floor = db.query(Floor).filter(Floor.id == node.floor_id).first()
    building = db.query(Building).filter(Building.id == floor.building_id).first() if floor else None
    if not building or building.campus_id != campus_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"navigation node {node_id} not found")
    return node


def create_edge(db: Session, user: User, campus_id: int, data: NavigationEdgeCreate) -> NavigationEdge:
    assert_can_manage_campus(db, user, campus_id)
    if data.from_node_id == data.to_node_id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="edge endpoints must differ")
    _node_in_campus(db, campus_id, data.from_node_id)
    _node_in_campus(db, campus_id, data.to_node_id)
    existing = (
        db.query(NavigationEdge)
        .filter(
            ((NavigationEdge.from_node_id == data.from_node_id) & (NavigationEdge.to_node_id == data.to_node_id))
            | ((NavigationEdge.from_node_id == data.to_node_id) & (NavigationEdge.to_node_id == data.from_node_id))
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="edge already exists between these nodes")
    edge = NavigationEdge(**data.model_dump())
    db.add(edge)
    db.commit()
    db.refresh(edge)
    return edge


def list_edges(db: Session, user: User, campus_id: int, floor_id: int | None) -> list:
    assert_can_view_floor_plans(db, user, campus_id)
    query = db.query(NavigationEdge)
    if floor_id is not None:
        floor_node_ids = [n.id for n in db.query(NavigationNode).filter(NavigationNode.floor_id == floor_id).all()]
        query = query.filter(
            NavigationEdge.from_node_id.in_(floor_node_ids) | NavigationEdge.to_node_id.in_(floor_node_ids)
        )
    # Scope to this campus's nodes.
    campus_node_ids = (
        db.query(NavigationNode.id)
        .join(Floor, NavigationNode.floor_id == Floor.id)
        .join(Building, Floor.building_id == Building.id)
        .filter(Building.campus_id == campus_id)
        .all()
    )
    ids = {row[0] for row in campus_node_ids}
    return [e for e in query.order_by(NavigationEdge.id).all() if e.from_node_id in ids and e.to_node_id in ids]


def update_edge(db: Session, user: User, campus_id: int, edge_id: int, data: NavigationEdgeUpdate) -> NavigationEdge:
    assert_can_manage_campus(db, user, campus_id)
    edge = db.query(NavigationEdge).filter(NavigationEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="navigation edge not found")
    _node_in_campus(db, campus_id, edge.from_node_id)  # 404 if outside this campus
    for field in ("distance_m", "is_accessible", "is_bidirectional", "requires_stairs"):
        value = getattr(data, field)
        if value is not None:
            setattr(edge, field, value)
    db.commit()
    db.refresh(edge)
    return edge


def delete_edge(db: Session, user: User, campus_id: int, edge_id: int) -> None:
    assert_can_manage_campus(db, user, campus_id)
    edge = db.query(NavigationEdge).filter(NavigationEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="navigation edge not found")
    _node_in_campus(db, campus_id, edge.from_node_id)
    db.delete(edge)
    db.commit()
