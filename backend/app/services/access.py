"""Location access control (Phase 4, Spec §8).

Visibility is computed from the user's APPROVED campus membership role
(effective_campus_role) and applied in SQL before serialization, so
unauthorized rooms never reach a response. Super admins and the campus's
own campus admins see every classification (they manage the locations).
Rooms on campus-less legacy buildings are PUBLIC-only for everyone except
super/legacy admins.
"""

from sqlalchemy.orm import Session

from app.models.room import AccessClassification, Room
from app.models.user import User
from app.services.tenancy import effective_campus_role, is_super_admin
from app.models.tenancy import MembershipRole


def _classifications_for_role(role: MembershipRole, manager: bool) -> set[AccessClassification]:
    if manager:
        return set(AccessClassification)
    if role == MembershipRole.staff:
        return {AccessClassification.public, AccessClassification.student_staff, AccessClassification.staff_only}
    if role == MembershipRole.student:
        return {AccessClassification.public, AccessClassification.student_staff}
    return {AccessClassification.public}


def visible_classifications(db: Session, user: User | None, campus_id: int | None) -> set[AccessClassification]:
    if user is not None and is_super_admin(user):
        return set(AccessClassification)
    if campus_id is None:
        return {AccessClassification.public}
    role = effective_campus_role(db, user, campus_id)
    return _classifications_for_role(role, manager=role == MembershipRole.campus_admin)


def room_campus_id(room: Room) -> int | None:
    floor = room.floor
    building = floor.building if floor else None
    return building.campus_id if building else None


def can_view_room(db: Session, user: User | None, room: Room) -> bool:
    return room.access_classification in visible_classifications(db, user, room_campus_id(room))
