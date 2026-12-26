"""Phase 6 indoor service: QR checkpoints, resolution, Dijkstra routing.

Routing is Dijkstra over the admin-configured navigation graph (nodes +
edges from Phase 5). A* is intentionally not used yet: normalized per-plan
coordinates are not comparable distances across floors, so a cross-floor
heuristic would be fabricated. If/when plans carry metric scales, A* can
replace the search without changing the API.
No route is ever invented: unreachable destinations return 404.
"""

import hashlib
import heapq
import logging
import secrets
from collections import defaultdict

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models._timestamps import utcnow
from app.models.building import Building
from app.models.floor import Floor
from app.models.floor_plan import NavigationEdge, NavigationNode, NavigationNodeType
from app.models.qr_checkpoint import QRCheckpoint, QRCheckpointStatus
from app.models.room import Room
from app.models.user import User
from app.schemas.indoor import IndoorRouteRequest, NodeRef, RouteStep
from app.models.history import NavigationKind
from app.services.access import can_view_room
from app.services.history import record_navigation
from app.services.campus_info import get_building_or_404, get_floor_or_404
from app.services.floor_plans import assert_can_view_floor_plans
from app.services.tenancy import assert_can_manage_campus

logger = logging.getLogger("scgs.indoor")

_NOT_FOUND = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="not found")
_INVALID_QR = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="invalid QR checkpoint")


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


# --- QR checkpoint management -------------------------------------------------


def _manage_floor(db: Session, user: User, campus_id: int, building_id: int, floor_id: int) -> Floor:
    assert_can_manage_campus(db, user, campus_id)
    return get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id)


def _checkpoint_for_node(db: Session, node: NavigationNode) -> QRCheckpoint | None:
    return db.query(QRCheckpoint).filter(QRCheckpoint.node_id == node.id).first()


def create_checkpoint(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, node_id: int) -> tuple[QRCheckpoint, str]:
    floor = _manage_floor(db, user, campus_id, building_id, floor_id)
    node = db.query(NavigationNode).filter(NavigationNode.id == node_id, NavigationNode.floor_id == floor.id).first()
    if not node:
        raise _NOT_FOUND
    if node.node_type != NavigationNodeType.qr:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="QR checkpoints require a QR navigation node")
    if _checkpoint_for_node(db, node):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="checkpoint already exists for this node; regenerate its token instead")
    raw = secrets.token_urlsafe(32)
    checkpoint = QRCheckpoint(node_id=node.id, token_hash=_hash_token(raw), status=QRCheckpointStatus.active)
    db.add(checkpoint)
    db.commit()
    db.refresh(checkpoint)
    return checkpoint, raw


def list_checkpoints(db: Session, user: User, campus_id: int, building_id: int, floor_id: int) -> list:
    floor = _manage_floor(db, user, campus_id, building_id, floor_id)
    return (
        db.query(QRCheckpoint)
        .join(NavigationNode, QRCheckpoint.node_id == NavigationNode.id)
        .filter(NavigationNode.floor_id == floor.id)
        .order_by(QRCheckpoint.id)
        .all()
    )


def get_checkpoint(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, checkpoint_id: int) -> QRCheckpoint:
    _manage_floor(db, user, campus_id, building_id, floor_id)
    checkpoint = db.query(QRCheckpoint).filter(QRCheckpoint.id == checkpoint_id).first()
    if not checkpoint:
        raise _NOT_FOUND
    node = db.query(NavigationNode).filter(NavigationNode.id == checkpoint.node_id).first()
    if not node or node.floor_id != floor_id:
        raise _NOT_FOUND
    return checkpoint


def regenerate_checkpoint(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, checkpoint_id: int) -> tuple[QRCheckpoint, str]:
    checkpoint = get_checkpoint(db, user, campus_id, building_id, floor_id, checkpoint_id)
    raw = secrets.token_urlsafe(32)
    checkpoint.token_hash = _hash_token(raw)
    checkpoint.status = QRCheckpointStatus.active
    db.commit()
    db.refresh(checkpoint)
    return checkpoint, raw


def revoke_checkpoint(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, checkpoint_id: int) -> QRCheckpoint:
    checkpoint = get_checkpoint(db, user, campus_id, building_id, floor_id, checkpoint_id)
    checkpoint.status = QRCheckpointStatus.revoked
    db.commit()
    db.refresh(checkpoint)
    return checkpoint


# --- Resolution + routing -----------------------------------------------------


def _node_ref(db: Session, node: NavigationNode) -> NodeRef:
    floor = db.query(Floor).filter(Floor.id == node.floor_id).first()
    room_name = None
    if node.room_id:
        room = db.query(Room).filter(Room.id == node.room_id).first()
        room_name = room.room_name if room else None
    return NodeRef(
        node_id=node.id,
        floor_id=node.floor_id,
        building_id=floor.building_id if floor else 0,
        node_type=node.node_type,
        room_id=node.room_id,
        room_name=room_name,
        label=node.label,
        x=node.x,
        y=node.y,
    )


def _campus_node_ids(db: Session, campus_id: int) -> set[int]:
    rows = (
        db.query(NavigationNode.id)
        .join(Floor, NavigationNode.floor_id == Floor.id)
        .join(Building, Floor.building_id == Building.id)
        .filter(Building.campus_id == campus_id)
        .all()
    )
    return {row[0] for row in rows}


def _active_checkpoint_by_token(db: Session, raw_token: str) -> QRCheckpoint:
    checkpoint = db.query(QRCheckpoint).filter(QRCheckpoint.token_hash == _hash_token(raw_token)).first()
    if not checkpoint or checkpoint.status != QRCheckpointStatus.active:
        raise _INVALID_QR
    return checkpoint


def resolve_qr(db: Session, user: User, campus_id: int, raw_token: str) -> tuple[QRCheckpoint, NodeRef]:
    assert_can_view_floor_plans(db, user, campus_id)
    checkpoint = _active_checkpoint_by_token(db, raw_token)
    node = db.query(NavigationNode).filter(NavigationNode.id == checkpoint.node_id).first()
    if not node or node.id not in _campus_node_ids(db, campus_id):
        raise _INVALID_QR
    checkpoint.last_scanned_at = utcnow()
    db.commit()
    return checkpoint, _node_ref(db, node)


def _room_node_for_view(db: Session, viewer: User, campus_id: int, room_id: int) -> NavigationNode:
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room or not can_view_room(db, viewer, room):
        raise _NOT_FOUND
    node = (
        db.query(NavigationNode)
        .filter(NavigationNode.room_id == room.id, NavigationNode.node_type == NavigationNodeType.room)
        .first()
    )
    if not node or node.id not in _campus_node_ids(db, campus_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="no navigation node configured for this room")
    return node


def dijkstra(adjacency: dict[int, list[tuple[int, float, object]]], start_id: int, goal_id: int):
    """Shortest path by distance_m. adjacency: node -> [(neighbour, distance, edge)]."""
    best: dict[int, float] = {start_id: 0.0}
    previous: dict[int, tuple[int, object]] = {}
    heap: list[tuple[float, int]] = [(0.0, start_id)]
    visited: set[int] = set()
    while heap:
        distance, node_id = heapq.heappop(heap)
        if node_id in visited:
            continue
        visited.add(node_id)
        if node_id == goal_id:
            break
        for neighbour, weight, edge in adjacency.get(node_id, []):
            if neighbour in visited:
                continue
            candidate = distance + weight
            if neighbour not in best or candidate < best[neighbour]:
                best[neighbour] = candidate
                previous[neighbour] = (node_id, edge)
                heapq.heappush(heap, (candidate, neighbour))
    if goal_id not in best:
        return None, None
    path = [goal_id]
    edges = []
    node_id = goal_id
    while node_id != start_id:
        parent, edge = previous[node_id]
        edges.append((parent, node_id, edge))
        path.append(parent)
        node_id = parent
    path.reverse()
    edges.reverse()
    return path, edges


def calculate_indoor_route(db: Session, user: User, campus_id: int, data: IndoorRouteRequest):
    assert_can_view_floor_plans(db, user, campus_id)
    starts = [data.from_node_id is not None, data.from_qr_token is not None, data.from_room_id is not None]
    if sum(starts) != 1:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="provide exactly one of from_node_id, from_qr_token, from_room_id")
    destinations = [data.to_room_id is not None, data.to_node_id is not None]
    if sum(destinations) != 1:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="provide exactly one of to_room_id, to_node_id")

    campus_ids = _campus_node_ids(db, campus_id)

    if data.from_qr_token is not None:
        checkpoint = _active_checkpoint_by_token(db, data.from_qr_token)
        start_node = db.query(NavigationNode).filter(NavigationNode.id == checkpoint.node_id).first()
        if not start_node or start_node.id not in campus_ids:
            raise _INVALID_QR
        checkpoint.last_scanned_at = utcnow()
        db.commit()
    elif data.from_room_id is not None:
        start_node = _room_node_for_view(db, user, campus_id, data.from_room_id)
    else:
        start_node = db.query(NavigationNode).filter(NavigationNode.id == data.from_node_id).first()
        if not start_node or start_node.id not in campus_ids:
            raise _NOT_FOUND
        # A ROOM start node implies its room; enforce visibility there too.
        if start_node.room_id:
            _room_node_for_view(db, user, campus_id, start_node.room_id)

    if data.to_room_id is not None:
        goal_node = _room_node_for_view(db, user, campus_id, data.to_room_id)
    else:
        goal_node = db.query(NavigationNode).filter(NavigationNode.id == data.to_node_id).first()
        if not goal_node or goal_node.id not in campus_ids:
            raise _NOT_FOUND
        if goal_node.room_id:
            _room_node_for_view(db, user, campus_id, goal_node.room_id)

    edges = (
        db.query(NavigationEdge)
        .filter(NavigationEdge.from_node_id.in_(campus_ids), NavigationEdge.to_node_id.in_(campus_ids))
        .all()
    )

    adjacency: dict[int, list[tuple[int, float, object]]] = defaultdict(list)
    for edge in edges:
        if data.accessible_only and (not edge.is_accessible or edge.requires_stairs):
            continue
        adjacency[edge.from_node_id].append((edge.to_node_id, edge.distance_m, edge))
        if edge.is_bidirectional:
            adjacency[edge.to_node_id].append((edge.from_node_id, edge.distance_m, edge))

    path, leg_edges = dijkstra(adjacency, start_node.id, goal_node.id)
    if path is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="no indoor route found between these points")

    steps = [
        RouteStep(
            from_node_id=from_id,
            to_node_id=to_id,
            distance_m=edge.distance_m,
            is_accessible=edge.is_accessible,
            requires_stairs=edge.requires_stairs,
        )
        for from_id, to_id, edge in leg_edges
    ]
    total = sum(step.distance_m for step in steps)
    destination_ref = _node_ref(db, goal_node)
    record_navigation(
        db, user, campus_id, NavigationKind.indoor,
        destination_ref.room_name or destination_ref.label or f"node {goal_node.id}",
        total, max(1, int(round(total / 1.4))) if steps else 0,
    )
    return {
        "start": _node_ref(db, start_node),
        "destination": _node_ref(db, goal_node),
        "node_path": path,
        "steps": steps,
        "total_distance_m": total,
        "estimated_time_seconds": max(1, int(round(total / 1.4))) if steps else 0,
        "accessible_only": data.accessible_only,
        "requires_stairs": any(step.requires_stairs for step in steps),
    }

