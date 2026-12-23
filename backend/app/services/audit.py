from sqlalchemy.orm import Session

from app.models.auditlog import AuditLog


def log_action(db: Session, *, user_id: int | None, action: str, resource: str, ip_address: str = "unknown") -> None:
    if user_id is None:
        return
    db.add(AuditLog(user_id=user_id, action=action, resource=resource, ip_address=ip_address or "unknown"))
