"""Phase 9 (Compass): favorites, histories, dashboard aggregates."""

import pytest

import app.services.auth as auth_service
import app.services.outdoor as outdoor_service
from app.core.config import settings
from app.core.security import Hash
from app.models._timestamps import utcnow
from app.models.user import RoleEnum, User


@pytest.fixture()
def sent_mail(monkeypatch):
    captured = []
    monkeypatch.setattr(auth_service, "send_email", lambda to, subject, body: captured.append((to, body)) or True)
    return captured


def _db_user(SessionLocal, email, *, role=RoleEnum.student, is_super_admin=False, verified=False):
    db = SessionLocal()
    try:
        user = User(
            full_name=email.split("@")[0].title(),
            email=email,
            password=Hash.password_hash("Password!123"),
            role=role,
            is_super_admin=is_super_admin,
            email_verified_at=utcnow() if verified else None,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user.id
    finally:
        db.close()


def _headers(c, email, password="Password!123"):
    r = c.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def world(client, sent_mail, monkeypatch):
    c, SessionLocal = client
    _db_user(SessionLocal, "root@must.ac.tz", is_super_admin=True, verified=True)
    super_h = _headers(c, "root@must.ac.tz")
    uni = c.post("/api/v1/universities", json={"name": "MUST", "short_name": "MUST", "country": "Tanzania"}, headers=super_h).json()
    campus = c.post("/api/v1/campuses", json={"university_id": uni["id"], "name": "Main Campus"}, headers=super_h).json()
    cid = campus["id"]
    c.post(
        "/api/v1/admin/campus-admins",
        json={"campus_id": cid, "full_name": "Admin", "email": "admin@must.ac.tz", "password": "Password!123"},
        headers=super_h,
    )
    admin_h = _headers(c, "admin@must.ac.tz")
    _db_user(SessionLocal, "sara@must.ac.tz", verified=True)
    student_h = _headers(c, "sara@must.ac.tz")
    req = c.post(f"/api/v1/campuses/{cid}/memberships/request", json={"role": "STUDENT"}, headers=student_h).json()
    assert c.patch(f"/api/v1/campuses/{cid}/memberships/{req['id']}", json={"status": "APPROVED"}, headers=admin_h).status_code == 200

    building = c.post(
        f"/api/v1/campuses/{cid}/buildings",
        json={"building_name": "Engineering", "building_code": "ENG", "description": "Block", "latitude": -8.9415, "longitude": 33.4172},
        headers=admin_h,
    ).json()
    floor = c.post(f"/api/v1/campuses/{cid}/buildings/{building['id']}/floors", json={"floor_name": "Ground"}, headers=admin_h).json()

    def room(name, classification, number=1):
        r = c.post(
            f"/api/v1/campuses/{cid}/buildings/{building['id']}/floors/{floor['id']}/rooms",
            json={"room_name": name, "room_number": number, "room_type": "room", "access_classification": classification},
            headers=admin_h,
        )
        assert r.status_code == 201, r.text
        return r.json()

    public_room = room("Lecture Hall B201", "PUBLIC", 201)
    staff_room = room("Staff Records Office", "STAFF_ONLY", 2)

    def node(node_type, room_id=None):
        payload = {"node_type": node_type, "x": 0.5, "y": 0.5}
        if room_id:
            payload["room_id"] = room_id
        r = c.post(f"/api/v1/campuses/{cid}/buildings/{building['id']}/floors/{floor['id']}/nodes", json=payload, headers=admin_h)
        assert r.status_code == 201, r.text
        return r.json()

    entrance = node("ENTRANCE")
    room_node = node("ROOM", public_room["id"])
    edge = c.post(
        f"/api/v1/campuses/{cid}/navigation/edges",
        json={"from_node_id": entrance["id"], "to_node_id": room_node["id"], "distance_m": 15.0},
        headers=admin_h,
    )
    assert edge.status_code == 201, edge.text

    monkeypatch.setattr(settings, "ROUTING_PROVIDER", "osrm")
    monkeypatch.setattr(settings, "ROUTING_BASE_URL", "https://routing.example.test")
    monkeypatch.setattr(
        outdoor_service,
        "_request_json",
        lambda m, u, **kw: {
            "code": "Ok",
            "routes": [{"distance": 420.0, "duration": 301.0, "geometry": {"coordinates": [[33.41, -8.94], [33.4172, -8.9415]]}, "legs": []}],
        },
    )
    return {
        "c": c, "campus": campus, "building": building, "floor": floor,
        "public_room": public_room, "staff_room": staff_room,
        "entrance": entrance, "admin": admin_h, "super": super_h, "student": student_h,
        "SessionLocal": SessionLocal,
    }


def test_favorites_flow_and_visibility(world):
    w, c = world, world["c"]
    h = w["student"]
    room_id = w["public_room"]["id"]
    r = c.post("/api/v1/users/me/favorites", json={"room_id": room_id}, headers=h)
    assert r.status_code == 201, r.text
    assert r.json()["room_name"] == "Lecture Hall B201"
    assert c.post("/api/v1/users/me/favorites", json={"room_id": room_id}, headers=h).status_code == 409
    # Restricted room cannot be favorited by a student (hidden -> 404).
    assert c.post("/api/v1/users/me/favorites", json={"room_id": w["staff_room"]["id"]}, headers=h).status_code == 404

    listed = c.get("/api/v1/users/me/favorites", headers=h)
    assert [f["room_id"] for f in listed.json()] == [room_id]
    assert c.delete(f"/api/v1/users/me/favorites/{room_id}", headers=h).status_code == 204
    assert c.get("/api/v1/users/me/favorites", headers=h).json() == []
    # Anonymous access is rejected.
    assert c.get("/api/v1/users/me/favorites").status_code == 401


def test_search_and_navigation_history_recorded(world):
    w, c = world, world["c"]
    h = w["student"]
    cid = w["campus"]["id"]
    assert c.get(f"/api/v1/campuses/{cid}/search", params={"q": "lecture"}, headers=h).status_code == 200
    history = c.get("/api/v1/users/me/search-history", headers=h).json()
    assert any(entry["query"] == "lecture" and entry["campus_id"] == cid for entry in history)

    # Outdoor route (mocked provider) is recorded.
    r = c.post(
        f"/api/v1/campuses/{cid}/navigation/outdoor-route",
        json={"from_latitude": -8.94, "from_longitude": 33.41, "to_room_id": w["public_room"]["id"]},
        headers=h,
    )
    assert r.status_code == 200, r.text
    # Indoor route is recorded.
    r = c.post(
        f"/api/v1/campuses/{cid}/navigation/indoor-route",
        json={"from_node_id": w["entrance"]["id"], "to_room_id": w["public_room"]["id"]},
        headers=h,
    )
    assert r.status_code == 200, r.text

    nav = c.get("/api/v1/users/me/navigation-history", headers=h).json()
    kinds = {(entry["kind"], entry["distance_m"]) for entry in nav}
    assert ("OUTDOOR", 420.0) in kinds
    assert ("INDOOR", 15.0) in kinds

    assert c.delete("/api/v1/users/me/search-history", headers=h).status_code == 200
    assert c.get("/api/v1/users/me/search-history", headers=h).json() == []


def test_campus_overview_and_platform_stats_guards(world):
    w, c = world, world["c"]
    cid = w["campus"]["id"]
    overview = c.get(f"/api/v1/campuses/{cid}/admin/overview", headers=w["admin"])
    assert overview.status_code == 200, overview.text
    body = overview.json()
    assert body["buildings"] == 1 and body["rooms"] == 2 and body["navigation_nodes"] == 2 and body["navigation_edges"] == 1
    assert c.get(f"/api/v1/campuses/{cid}/admin/overview", headers=w["student"]).status_code == 403

    stats = c.get("/api/v1/admin/stats", headers=w["super"])
    assert stats.status_code == 200, stats.text
    assert stats.json()["universities"] == 1 and stats.json()["campuses"] == 1 and stats.json()["users"] >= 3
    assert c.get("/api/v1/admin/stats", headers=w["admin"]).status_code == 403
