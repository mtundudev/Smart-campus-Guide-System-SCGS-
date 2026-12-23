"""Create or promote an admin user.

Usage (from backend/):
    python -m scripts.create_admin admin@must.ac.tz "StrongPassword123" "Campus Admin"
"""

import argparse
from sqlalchemy.exc import IntegrityError

from app.core.database import SessionLocal
from app.core.security import Hash
from app.models.user import RoleEnum, User


def main():
    parser = argparse.ArgumentParser(description="Create or promote an admin user")
    parser.add_argument("email")
    parser.add_argument("password")
    parser.add_argument("full_name", default="Administrator", nargs="?")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == args.email).first()
        if user:
            user.role = RoleEnum.admin
            user.is_active = True
            user.password = Hash.password_hash(args.password)
            action = "promoted to admin"
        else:
            user = User(
                full_name=args.full_name,
                email=args.email,
                password=Hash.password_hash(args.password),
                role=RoleEnum.admin,
                is_active=True,
            )
            db.add(user)
            action = "created as admin"
        db.commit()
        print(f"User {args.email} {action} (id={user.id})")
    except IntegrityError:
        db.rollback()
        print("Failed: invalid or conflicting user data")
    finally:
        db.close()


if __name__ == "__main__":
    main()
