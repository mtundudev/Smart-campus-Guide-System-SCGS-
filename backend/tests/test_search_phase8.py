"""Phase 8 (Compass): authorized smart search + suggestions."""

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


@pytest.fixture()
def world(client, sent_mail):
    c, SessionLocal = client
    _db_user(SessionLocal, "root@must.ac.tz", is_super_admin=True, verified=True)
    super_h = _headers(c, "root@must.ac.tz")
    uni = c.post("/api/v1/universities", json={"name": "MUST", "short_name": "MUST", "country": "Tanzania"}, headers=super_h).json()
    campus = c.post("/api/v1/campuses", json={"university_id": uni["id"], "name": "Main Campus"}, headers=super_h).json()
    campus2 = c.post("/api/v1/campuses", json={"university_id": uni["id"], "name": "Other Campus"}, headers=super_h).json()
    cid = campus["id"]
    c.post(
        "/api/v1/admin/campus-admins",
        json={"campus_id": cid, "full_name": "Admin", "email": "admin@must.ac.tz", "password": "Password!123"},
        headers=super_h,
    )
    admin_h = _headers(c, "admin@must.ac.tz")

    def approved(email, role):
        _db_user(SessionLocal, email, verified=True)
        h = _headers(c, email)
        req = c.post(f"/api/v1/campuses/{cid}/memberships/request", json={"role": role}, headers=h).json()
        assert c.patch(f"/api/v1/campuses/{cid}/memberships/{req['id']}", json={"status": "APPROVED"}, headers=admin_h).status_code == 200
        return h

    student_h = approved("sara@must.ac.tz", "STUDENT")
    staff_h = approved("steve@must.ac.tz", "STAFF")

    eng = c.post(f"/api/v1/campuses/{cid}/buildings", json={"building_name": "Engineering", "building_code": "ENG", "description": "Block"}, headers=admin_h).json()
    lib = c.post(f"/api/v1/campuses/{cid}/buildings", json={"building_name": "Library", "building_code": "LIB", "description": "Library"}, headers=admin_h).json()
    eng_floor = c.post(f"/api/v1/campuses/{cid}/buildings/{eng['id']}/floors", json={"floor_name": "Ground"}, headers=admin_h).json()
    lib_floor = c.post(f"/api/v1/campuses/{cid}/buildings/{lib['id']}/floors", json={"floor_name": "Ground"}, headers=admin_h).json()

    def room(building, floor, name, number, room_type, classification):
        r = c.post(
            f"/api/v1/campuses/{cid}/buildings/{building['id']}/floors/{floor['id']}/rooms",
            json={"room_name": name, "room_number": number, "room_type": room_type, "access_classification": classification},
            headers=admin_h,
        )
        assert r.status_code == 201, r.text
        return r.json()

    rooms = {
        "lecture": room(eng, eng_floor, "Lecture Hall B201", 201, "lecture", "PUBLIC"),
        "computer_lab": room(eng, eng_floor, "Computer Lab 1", 1, "lab", "STUDENT_STAFF"),
        "records": room(eng, eng_floor, "Staff Records Office", 2, "office", "STAFF_ONLY"),
        "secret": room(lib, lib_floor, "VC Secret Office", 3, "office", "RESTRICTED"),
        "physics_lab": room(lib, lib_floor, "Physics Laboratory", 4, "lab", "PUBLIC"),
        "reading": room(lib, lib_floor, "Main Library Reading Room", 5, "library", "PUBLIC"),
    }

    # A room on another campus that must never leak into campus-1 results.
    other_building = c.post(f"/api/v1/campuses/{campus2['id']}/buildings", json={"building_name": "Annex", "building_code": "ANX", "description": "Other"}, headers=super_h).json()
    other_floor = c.post(f"/api/v1/campuses/{campus2['id']}/buildings/{other_building['id']}/floors", json={"floor_name": "Ground"}, headers=super_h).json()
    c.post(
        f"/api/v1/campuses/{campus2['id']}/buildings/{other_building['id']}/floors/{other_floor['id']}/rooms",
        json={"room_name": "Other Lecture Theatre", "room_number": 1, "room_type": "lecture", "access_classification": "PUBLIC"},
        headers=super_h,
    )

    return {
        "c": c, "campus": campus, "campus2": campus2, "eng": eng, "lib": lib,
        "rooms": rooms, "student": student_h, "staff": staff_h,
    }


def _search(w, q, headers=None, campus=None, **params):
    campus = campus or w["campus"]
    return w["c"].get(f"/api/v1/campuses/{campus['id']}/search", params={"q": q, **params}, headers=headers)


def _names(response):
    return {item["room_name"] for item in response.json()["items"]}


def test_search_permissions_applied_before_matching(world):
    w = world
    assert _names(_search(w, "lecture")) == {"Lecture Hall B201"}
    assert _names(_search(w, "lab")) == {"Physics Laboratory"}
    assert _names(_search(w, "computer lab", headers=w["student"])) == {"Computer Lab 1"}
    assert _names(_search(w, "records")) == set()
    assert _names(_search(w, "records", headers=w["student"])) == set()
    assert _names(_search(w, "records", headers=w["staff"])) == {"Staff Records Office"}
    assert _names(_search(w, "office", headers=w["staff"])) == {"Staff Records Office"}


def test_typo_tolerance_number_and_ranking(world):
    w = world
    typo = _search(w, "enginering")
    assert typo.status_code == 200
    assert typo.json()["total"] >= 1
    assert all(item["building_name"] == "Engineering" for item in typo.json()["items"])
    assert _names(_search(w, "201")) == {"Lecture Hall B201"}
    exact = _search(w, "Lecture Hall B201")
    assert exact.json()["items"][0]["room_name"] == "Lecture Hall B201"
    assert exact.json()["items"][0]["score"] == 100.0


def test_filters_and_pagination(world):
    w = world
    labs = _search(w, "lab", headers=w["student"], room_type="lab")
    assert _names(labs) == {"Computer Lab 1", "Physics Laboratory"}
    only_lib = _search(w, "lab", headers=w["student"], building_id=w["lib"]["id"])
    assert _names(only_lib) == {"Physics Laboratory"}
    # Classification filter can only narrow the visible set, never widen it.
    assert _names(_search(w, "office", headers=w["student"], access_classification="STAFF_ONLY")) == set()
    assert _names(_search(w, "office", headers=w["staff"], access_classification="STAFF_ONLY")) == {"Staff Records Office"}

    page1 = _search(w, "lab", headers=w["student"], limit=1, offset=0).json()
    page2 = _search(w, "lab", headers=w["student"], limit=1, offset=1).json()
    assert page1["total"] == 2 and page2["total"] == 2
    assert page1["items"][0]["room_id"] != page2["items"][0]["room_id"]


def test_suggestions_are_authorized(world):
    w = world
    sug = w["c"].get(f"/api/v1/campuses/{w['campus']['id']}/search/suggestions", params={"q": "lec"}, headers=w["student"])
    assert sug.status_code == 200
    names = {s["room_name"] for s in sug.json()["suggestions"]}
    assert "Lecture Hall B201" in names
    anon = w["c"].get(f"/api/v1/campuses/{w['campus']['id']}/search/suggestions", params={"q": "sec"})
    assert all("Secret" not in s["room_name"] for s in anon.json()["suggestions"])
    staff_sug = w["c"].get(f"/api/v1/campuses/{w['campus']['id']}/search/suggestions", params={"q": "rec"}, headers=w["staff"])
    assert "Staff Records Office" in {s["room_name"] for s in staff_sug.json()["suggestions"]}


def test_search_is_campus_scoped(world):
    w = world
    names = _names(_search(w, "lecture", headers=w["student"]))
    assert "Other Lecture Theatre" not in names
    other = _search(w, "lecture", campus=w["campus2"])
    assert _names(other) == {"Other Lecture Theatre"}
