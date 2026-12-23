import os
import uuid

from fastapi.testclient import TestClient

# Make sure app import sees test-safe defaults when run directly.
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-secret-key")
os.environ.setdefault("ALGORITHM", "HS256")
os.environ.setdefault("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:3000")
os.environ.setdefault("LOGIN_RATE_LIMIT_ATTEMPTS", "100")
os.environ.setdefault("LOGIN_RATE_LIMIT_WINDOW_SECONDS", "60")


def _uid() -> str:
    return uuid.uuid4().hex[:8]


def test_health_and_ready(client):
    c, _ = client
    assert c.get("/health").status_code == 200
    ready = c.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"


def test_register_login_and_auth_guards(client):
    c, _ = client
    email = f"student_{_uid()}@must.ac.tz"
    r = c.post("/Auth/", json={"full_name": "Student One", "email": email, "password": "Passw0rd!123"})
    assert r.status_code == 201
    body = r.json()
    assert "password" not in body
    assert body["role"] == "STUDENT"

    bad = c.post("/Auth/", json={"full_name": "Bad", "email": f"bad_{_uid()}@must.ac.tz", "password": "Passw0rd!123", "role": "ADMIN"})
    assert bad.status_code == 422

    bad_login = c.post("/Auth/login", data={"username": email, "password": "wrong"})
    assert bad_login.status_code == 401

    ok = c.post("/Auth/login", data={"username": email, "password": "Passw0rd!123"})
    assert ok.status_code == 200
    token = ok.json()["access_token"]
    me = c.get("/Auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200

    blocked = c.post(
        "/Building/create",
        json={"building_name": "X", "building_code": "X1", "description": "x"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert blocked.status_code == 403


def test_building_floor_room_location_route_flow(client):
    c, SessionLocal = client
    from tests.conftest import auth_headers, make_admin

    ha = auth_headers(c, make_admin(SessionLocal))
    uid = _uid()

    b = c.post("/Building/create", json={"building_name": f"Block {uid}", "building_code": f"B{uid[:3]}", "description": "Main"}, headers=ha)
    assert b.status_code == 201
    bid = b.json()["id"]

    dup = c.post("/Building/create", json={"building_name": f"Block {uid}", "building_code": f"B{uid[:3]}", "description": "Main"}, headers=ha)
    assert dup.status_code == 409

    f = c.post("/Floor/create", json={"floor_name": "Ground", "building_id": bid}, headers=ha)
    assert f.status_code == 201
    fid = f.json()["id"]

    r1 = c.post("/Room/create", json={"room_name": f"Lab {uid}", "room_number": 101, "room_type": "lab", "capacity": 30, "floor_id": fid}, headers=ha)
    assert r1.status_code == 201
    rid1 = r1.json()["id"]
    r2 = c.post("/Room/create", json={"room_name": f"Office {uid}", "room_number": 102, "room_type": "office", "capacity": 5, "floor_id": fid}, headers=ha)
    assert r2.status_code == 201
    rid2 = r2.json()["id"]

    l1 = c.post("/Location/create", json={"room_id": rid1, "latitude": -8.9396, "longitude": 33.4164}, headers=ha)
    assert l1.status_code == 201
    lid1 = l1.json()["id"]
    l2 = c.post("/Location/create", json={"room_id": rid2, "latitude": -8.9390, "longitude": 33.4170}, headers=ha)
    assert l2.status_code == 201
    lid2 = l2.json()["id"]

    route = c.post("/Route/create", json={"start_location_id": lid1, "end_location_id": lid2, "distance": 120.5, "estimated_time": 3}, headers=ha)
    assert route.status_code == 201

    dup_route = c.post("/Route/create", json={"start_location_id": lid2, "end_location_id": lid1, "distance": 120.5, "estimated_time": 3}, headers=ha)
    assert dup_route.status_code == 409

    nav = c.get(f"/Map/route?start_id={lid1}&end_id={lid2}")
    assert nav.status_code == 200
    assert nav.json()["total_estimated_time"] == 3

    search = c.get(f"/Map/search?q={uid[:3]}")
    assert search.status_code == 200
    assert len(search.json()) >= 1

    assert c.delete(f"/Location/{lid2}", headers=ha).status_code == 200
    assert c.delete(f"/Location/{lid1}", headers=ha).status_code == 200
    assert c.delete(f"/Room/{rid2}", headers=ha).status_code == 200
    assert c.delete(f"/Room/{rid1}", headers=ha).status_code == 200
    assert c.delete(f"/Floor/{fid}", headers=ha).status_code == 200
    assert c.delete(f"/Building/{bid}", headers=ha).status_code == 200
