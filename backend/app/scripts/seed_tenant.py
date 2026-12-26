"""Seed the first tenant (MUST) idempotently. Phase 3.

Usage:
    cd backend
    python -m app.scripts.seed_tenant

Defaults target Mbeya University of Science and Technology (MUST), Main Campus.
Override via env: UNIVERSITY_NAME, UNIVERSITY_SHORT_NAME, UNIVERSITY_COUNTRY,
UNIVERSITY_REGION, UNIVERSITY_WEBSITE, CAMPUS_NAME, CAMPUS_ADDRESS,
CAMPUS_LATITUDE, CAMPUS_LONGITUDE. Campus coordinates default to the
approximate MUST centre already used by the frontend fallback data —
replace with surveyed values for production.
Run `alembic upgrade head` and seed_admin before this.
"""

import os

from app.core.database import SessionLocal
from app.models.tenancy import Campus, University, UniversityStatus


def main() -> None:
    db = SessionLocal()
    try:
        short_name = os.environ.get("UNIVERSITY_SHORT_NAME", "MUST").strip() or "MUST"
        university = db.query(University).filter(University.short_name == short_name).first()
        if not university:
            university = University(
                name=os.environ.get("UNIVERSITY_NAME", "Mbeya University of Science and Technology"),
                short_name=short_name,
                country=os.environ.get("UNIVERSITY_COUNTRY", "Tanzania"),
                region=os.environ.get("UNIVERSITY_REGION", "Mbeya"),
                website=os.environ.get("UNIVERSITY_WEBSITE", "https://www.must.ac.tz"),
                status=UniversityStatus.active,
            )
            db.add(university)
            db.flush()
            print(f"Created university: {university.name}")
        else:
            print(f"University exists: {university.name}")

        campus_name = os.environ.get("CAMPUS_NAME", "Main Campus").strip() or "Main Campus"
        campus = (
            db.query(Campus)
            .filter(Campus.university_id == university.id, Campus.name == campus_name)
            .first()
        )
        if not campus:
            campus = Campus(
                university_id=university.id,
                name=campus_name,
                description="Main campus",
                address=os.environ.get("CAMPUS_ADDRESS", "Mbeya, Tanzania"),
                latitude=float(os.environ.get("CAMPUS_LATITUDE", "-8.9415")),
                longitude=float(os.environ.get("CAMPUS_LONGITUDE", "33.4172")),
            )
            db.add(campus)
            print(f"Created campus: {campus_name}")
        else:
            print(f"Campus exists: {campus_name}")
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    main()
