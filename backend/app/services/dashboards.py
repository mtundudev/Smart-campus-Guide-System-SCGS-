"""Phase 9 dashboard aggregates: campus overview + platform stats."""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.building import Building
from app.models.floor import Floor
from app.models.floor_plan import FloorPlan, NavigationEdge, NavigationNode
from app.models.qr_checkpoint import QRCheckpoint
from app.models.room import Room
from app.models.tenancy import Campus, CampusMembership, MembershipStatus, University
from app.models.user import User
from app.services.tenancy import assert_can_manage_campus, assert_super_admin


def campus_overview(db: Session, user: User, campus_id: int) -> dict:
    assert_can_manage_campus(db, user, campus_id)
    building_ids = [b.id for b in db.query(Building.id).filter(Building.campus_id == campus_id).all()]
    floor_ids = (
        [f.id for f in db.query(Floor.id).filter(Floor.building_id.in_(building_ids)).all()]
        if building_ids
        else []
    )
    node_ids = (
        [n.id for n in db.query(NavigationNode.id).filter(NavigationNode.floor_id.in_(floor_ids)).all()]
        if floor_ids
        else []
    )
    memberships = db.query(CampusMembership).filter(CampusMembership.campus_id == campus_id)
    return {
        "campus_id": campus_id,
        "buildings": len(building_ids),
        "floors": len(floor_ids),
        "rooms": db.query(Room).filter(Room.floor_id.in_(floor_ids)).count() if floor_ids else 0,
        "floor_plans": db.query(FloorPlan).filter(FloorPlan.floor_id.in_(floor_ids)).count() if floor_ids else 0,
        "navigation_nodes": len(node_ids),
        "navigation_edges": db.query(NavigationEdge).filter(NavigationEdge.from_node_id.in_(node_ids)).count() if node_ids else 0,
        "qr_checkpoints": db.query(QRCheckpoint).filter(QRCheckpoint.node_id.in_(node_ids)).count() if node_ids else 0,
        "pending_memberships": memberships.filter(CampusMembership.status == MembershipStatus.pending).count(),
        "memberships": memberships.count(),
    }


def platform_stats(db: Session, user: User) -> dict:
    assert_super_admin(user)
    return {
        "universities": db.query(University).count(),
        "campuses": db.query(Campus).count(),
        "users": db.query(User).count(),
        "memberships": db.query(CampusMembership).count(),
        "buildings": db.query(Building).count(),
        "rooms": db.query(Room).count(),
    }
