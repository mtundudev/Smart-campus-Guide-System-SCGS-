"""Create or update the initial admin account from environment settings.

Usage:
    cd backend
    python -m app.scripts.seed_admin
"""

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import Hash
from app.models._timestamps import utcnow
from app.models.user import RoleEnum, User


def main() -> None:
    email = settings.ADMIN_EMAIL.strip().lower()
    password = settings.ADMIN_PASSWORD
    full_name = settings.ADMIN_FULL_NAME.strip() or "System Administrator"
    if not email or not password:
        raise SystemExit("ADMIN_EMAIL and ADMIN_PASSWORD must be set")

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if user:
            user.full_name = full_name
            user.role = RoleEnum.admin
            user.is_active = True
            user.email_verified_at = utcnow()
            user.password = Hash.password_hash(password)
            db.commit()
            print(f"Updated admin user: {email}")
            return

        user = User(
            full_name=full_name,
            email=email,
            password=Hash.password_hash(password),
            role=RoleEnum.admin,
            is_active=True,
            email_verified_at=utcnow(),
        )
        db.add(user)
        db.commit()
        print(f"Created admin user: {email}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
