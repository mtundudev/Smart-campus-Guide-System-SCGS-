import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Ensure backend package is importable and env exists before app import.
BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-secret-key")
os.environ.setdefault("ALGORITHM", "HS256")
os.environ.setdefault("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:3000")
os.environ.setdefault("LOGIN_RATE_LIMIT_ATTEMPTS", "100")
os.environ.setdefault("LOGIN_RATE_LIMIT_WINDOW_SECONDS", "60")

from app.core.database import Base, get_db  # noqa: E402
import app.main as main_module  # noqa: E402
from app.core.security import Hash  # noqa: E402
from app.models.user import RoleEnum, User  # noqa: E402


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    main_module.app.dependency_overrides[get_db] = override_get_db
    # reset rate limiter state between tests
    from app.core.rate_limit import rate_limiter
    rate_limiter._hits.clear()

    with TestClient(main_module.app) as c:
        yield c, TestingSession

    main_module.app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def make_admin(SessionLocal):
    db = SessionLocal()
    try:
        user = User(
            full_name="Admin",
            email="admin@test.local",
            password=Hash.password_hash("AdminPass!123"),
            role=RoleEnum.admin,
            is_active=True,
        )
        db.add(user)
        db.commit()
    finally:
        db.close()
    return {"username": "admin@test.local", "password": "AdminPass!123"}


def auth_headers(client_app, creds):
    r = client_app.post("/Auth/login", data=creds)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
