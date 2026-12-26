"""Phase 4 (Compass): campus-scoped buildings/floors/rooms + classifications."""

import pytest

import app.services.auth as auth_service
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


def _approved_member(c, SessionLocal, admin_h, campus_id, email, role):
    """Register + verify (in DB) + request + approve a campus membership."""
    r = c.post(
        "/api/v1/auth/register",
        json={"full_name": email.split("@")[0], "email": email, "password": "Password!123", "confirm_password": "Password!123", "role": role},
    )
    assert r.status_code == 201, r.text
    db = SessionLocal()
    try:
        db.query(User).filter(User.email == email).first().email_verified_at = utcnow()
        db.commit()
    finally:
        db.close()
    h = _headers(c, email)
    req = c.post(f"/api/v1/campuses/{campus_id}/memberships/request", json={"role": role}, headers=h)
    assert req.status_code == 201, req.text
    mid = req.json()["id"]
    assert c.patch(f"/api/v1/campuses/{campus_id}/memberships/{mid}", json={"status": "APPROVED"}, headers=admin_h).status_code == 200
    return h


@pytest.fixture()
def campus_world(client, sent_mail):
    c, SessionLocal = client
    _db_user(SessionLocal, "root@must.ac.tz", is_super_admin=True, verified=True)
    super_h = _headers(c, "root@must.ac.tz")
    uni = c.post("/api/v1/universities", json={"name": "MUST", "short_name": "MUST", "country": "Tanzania"}, headers=super_h).json()
    campus = c.post("/api/v1/campuses", json={"university_id": uni["id"], "name": "Main Campus"}, headers=super_h).json()
    campus2 = c.post("/api/v1/campuses", json={"university_id": uni["id"], "name": "Other Campus"}, headers=super_h).json()
    c.post(
        "/api/v1/admin/campus-admins",
        json={"campus_id": campus["id"], "full_name": "Admin A", "email": "admin.a@must.ac.tz", "password": "Password!123"},
        headers=super_h,
    )
    c.post(
        "/api/v1/admin/campus-admins",
        json={"campus_id": campus2["id"], "full_name": "Admin B", "email": "admin.b@must.ac.tz", "password": "Password!123"},
        headers=super_h,
    )
    admin_a = _headers(c, "admin.a@must.ac.tz")
    admin_b = _headers(c, "admin.b@must.ac.tz")
    student_h = _approved_member(c, SessionLocal, admin_a, campus["id"], "sara@must.ac.tz", "STUDENT")
    staff_h = _approved_member(c, SessionLocal, admin_a, campus["id"], "steve@must.ac.tz", "STAFF")
    visitor_id = _db_user(SessionLocal, "visitor@must.ac.tz")
    visitor_h = _headers(c, "visitor@must.ac.tz")

    building = c.post(
        f"/api/v1/campuses/{campus['id']}/buildings",
        json={"building_name": "Engineering", "building_code": "ENG", "description": "Engineering block", "latitude": -8.94, "longitude": 33.41},
        headers=admin_a,
    )
    assert building.status_code == 201, building.text
    building = building.json()
    floor = c.post(
        f"/api/v1/campuses/{campus['id']}/buildings/{building['id']}/floors",
        json={"floor_name": "Ground", "floor_number": 0},
        headers=admin_a,
    ).json()
    rooms = {}
    for name, classification in [
        ("Public Lobby", "PUBLIC"),
        ("Lecture Room B201", "STUDENT_STAFF"),
        ("Staff Records Office", "STAFF_ONLY"),
        ("VC Secret Office", "RESTRICTED"),
    ]:
        r = c.post(
            f"/api/v1/campuses/{campus['id']}/buildings/{building['id']}/floors/{floor['id']}/rooms",
            json={"room_name": name, "room_number": 1, "room_type": "office", "access_classification": classification},
            headers=admin_a,
        )
        assert r.status_code == 201, r.text
        rooms[classification] = r.json()
    return {
        "c": c,
        "SessionLocal": SessionLocal,
        "campus": campus,
        "campus2": campus2,
        "building": building,
        "floor": floor,
        "rooms": rooms,
        "admin_a": admin_a,
        "admin_b": admin_b,
        "student": student_h,
        "staff": staff_h,
        "visitor": visitor_h,
        "visitor_id": visitor_id,
    }


def _rooms_url(w):
    return f"/api/v1/campuses/{w['campus']['id']}/buildings/{w['building']['id']}/floors/{w['floor']['id']}/rooms"


def _room_url(w, room_id):
    return f"{_rooms_url(w)}/{room_id}"


def _names(response):
    return {r["room_name"] for r in response.json()}


def test_classification_filtering_by_role(campus_world):
    w = campus_world
    c = w["c"]
    assert _names(c.get(_rooms_url(w))) == {"Public Lobby"}
    assert _names(c.get(_rooms_url(w), headers=w["visitor"])) == {"Public Lobby"}
    assert _names(c.get(_rooms_url(w), headers=w["student"])) == {"Public Lobby", "Lecture Room B201"}
    assert _names(c.get(_rooms_url(w), headers=w["staff"])) == {"Public Lobby", "Lecture Room B201", "Staff Records Office"}
    assert len(c.get(_rooms_url(w), headers=w["admin_a"]).json()) == 4


def test_restricted_room_hidden_on_detail_and_public_legacy_surfaces(campus_world):
    w = campus_world
    c = w["c"]
    restricted = w["rooms"]["RESTRICTED"]
    staff_only = w["rooms"]["STAFF_ONLY"]
    # Detail: 404 (existence hidden), not 403.
    assert c.get(_room_url(w, restricted["id"]), headers=w["staff"]).status_code == 404
    assert c.get(_room_url(w, staff_only["id"]), headers=w["student"]).status_code == 404
    assert c.get(_room_url(w, restricted["id"]), headers=w["admin_a"]).status_code == 200
    # Legacy public surfaces never expose non-PUBLIC rooms.
    assert c.get("/Map/search", params={"q": "VC Secret"}).json() == []
    assert c.get("/Map/search", params={"q": "Staff Records"}).json() == []
    legacy_names = {r["room_name"] for r in c.get("/Room").json()}
    assert "VC Secret Office" not in legacy_names and "Public Lobby" in legacy_names
    assert c.get(f"/Room/{restricted['id']}").status_code == 404


def test_writes_require_managing_that_campus(campus_world):
    w = campus_world
    c = w["c"]
    room_payload = {"room_name": "Sneaky Room", "room_number": 9, "room_type": "office", "access_classification": "PUBLIC"}
    # Student, visitor, and the OTHER campus's admin cannot write.
    assert c.post(_rooms_url(w), json=room_payload, headers=w["student"]).status_code == 403
    assert c.post(_rooms_url(w), json=room_payload, headers=w["visitor"]).status_code == 403
    assert c.post(_rooms_url(w), json=room_payload, headers=w["admin_b"]).status_code == 403
    # Wrong-campus path hides the building entirely.
    assert c.get(f"/api/v1/campuses/{w['campus2']['id']}/buildings/{w['building']['id']}").status_code == 404
    # Classification is mandatory on create.
    no_class = {k: v for k, v in room_payload.items() if k != "access_classification"}
    assert c.post(_rooms_url(w), json=no_class, headers=w["admin_a"]).status_code == 422


def test_reclassification_takes_effect_immediately(campus_world):
    w = campus_world
    c = w["c"]
    lobby = w["rooms"]["PUBLIC"]
    r = c.put(_room_url(w, lobby["id"]), json={"access_classification": "STAFF_ONLY"}, headers=w["admin_a"])
    assert r.status_code == 200, r.text
    assert r.json()["access_classification"] == "STAFF_ONLY"
    assert "Public Lobby" not in _names(c.get(_rooms_url(w), headers=w["student"]))
    assert "Public Lobby" in _names(c.get(_rooms_url(w), headers=w["staff"]))
