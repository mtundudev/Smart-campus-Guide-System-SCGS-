"""Phase 7 (Compass): outdoor routing via OSRM/ORS (mocked), honest failures."""

import httpx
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
    building = c.post(
        f"/api/v1/campuses/{cid}/buildings",
        json={"building_name": "Engineering", "building_code": "ENG", "description": "Block", "latitude": -8.9415, "longitude": 33.4172},
        headers=admin_h,
    ).json()
    no_coord = c.post(
        f"/api/v1/campuses/{cid}/buildings",
        json={"building_name": "Mystery Shed", "building_code": "MSH", "description": "No coords"},
        headers=admin_h,
    ).json()
    floor = c.post(f"/api/v1/campuses/{cid}/buildings/{building['id']}/floors", json={"floor_name": "Ground"}, headers=admin_h).json()

    def room(name, classification):
        r = c.post(
            f"/api/v1/campuses/{cid}/buildings/{building['id']}/floors/{floor['id']}/rooms",
            json={"room_name": name, "room_number": 1, "room_type": "room", "access_classification": classification},
            headers=admin_h,
        )
        assert r.status_code == 201, r.text
        return r.json()

    return {
        "c": c, "campus": campus, "building": building, "no_coord": no_coord,
        "public_room": room("Public Lobby", "PUBLIC"),
        "staff_room": room("Staff Records", "STAFF_ONLY"),
        "admin": admin_h, "monkeypatch": monkeypatch,
    }


def _route_url(w):
    return f"/api/v1/campuses/{w['campus']['id']}/navigation/outdoor-route"


def _from():
    return {"from_latitude": -8.94, "from_longitude": 33.41}


def _osrm_payload():
    return {
        "code": "Ok",
        "routes": [
            {
                "distance": 420.0,
                "duration": 301.0,
                "geometry": {"coordinates": [[33.41, -8.94], [33.4172, -8.9415]]},
                "legs": [{"steps": [{"distance": 420.0, "duration": 301.0, "name": "Campus Path", "maneuver": {"type": "depart"}}]}],
            }
        ],
    }


def test_no_provider_configured_is_honest_503(world, monkeypatch):
    w, c = world, world["c"]
    monkeypatch.setattr(settings, "ROUTING_PROVIDER", "")
    monkeypatch.setattr(settings, "ROUTING_BASE_URL", "")
    r = c.post(_route_url(w), json={**_from(), "to_building_id": w["building"]["id"]})
    assert r.status_code == 503


def test_osrm_route_parsed_and_url_order(world, monkeypatch):
    w, c = world, world["c"]
    monkeypatch.setattr(settings, "ROUTING_PROVIDER", "osrm")
    monkeypatch.setattr(settings, "ROUTING_BASE_URL", "https://routing.example.test/routed-foot")
    seen = {}

    def fake_request(method, url, **kwargs):
        seen["method"], seen["url"] = method, url
        return _osrm_payload()

    monkeypatch.setattr(outdoor_service, "_request_json", fake_request)
    r = c.post(_route_url(w), json={**_from(), "to_room_id": w["public_room"]["id"]})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["provider"] == "osrm"
    assert body["distance_m"] == 420.0 and body["duration_seconds"] == 301.0
    assert body["geometry"]["coordinates"][0] == [33.41, -8.94]
    assert "Public Lobby" in body["destination_label"]
    # OSRM expects lng,lat order in the URL path.
    assert "/route/v1/foot/33.41,-8.94;33.4172,-8.9415" in seen["url"]


def test_ors_route_parsed(world, monkeypatch):
    w, c = world, world["c"]
    monkeypatch.setattr(settings, "ROUTING_PROVIDER", "openrouteservice")
    monkeypatch.setattr(settings, "ROUTING_BASE_URL", "https://api.openrouteservice.org")
    monkeypatch.setattr(settings, "ROUTING_API_KEY", "test-key")
    monkeypatch.setattr(
        outdoor_service,
        "_request_json",
        lambda method, url, **kw: {
            "routes": [
                {
                    "summary": {"distance": 250.0, "duration": 180.0},
                    "geometry": {"coordinates": [[33.41, -8.94], [33.4172, -8.9415]]},
                    "segments": [{"steps": [{"instruction": "Head north", "distance": 250.0, "duration": 180.0}]}],
                }
            ]
        },
    )
    r = c.post(_route_url(w), json={**_from(), "to_building_id": w["building"]["id"]})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["provider"] == "openrouteservice" and body["distance_m"] == 250.0
    assert body["steps"][0]["instruction"] == "Head north"


def test_provider_no_route_and_transport_failure(world, monkeypatch):
    w, c = world, world["c"]
    real_request_json = outdoor_service._request_json
    monkeypatch.setattr(settings, "ROUTING_PROVIDER", "osrm")
    monkeypatch.setattr(settings, "ROUTING_BASE_URL", "https://routing.example.test")
    monkeypatch.setattr(outdoor_service, "_request_json", lambda m, u, **kw: {"code": "NoRoute", "routes": []})
    assert c.post(_route_url(w), json={**_from(), "to_building_id": w["building"]["id"]}).status_code == 404

    # Transport failure in the real HTTP helper surfaces as a clean 503.
    class BoomClient:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def request(self, method, url, **kwargs):
            raise httpx.ConnectError("down", request=httpx.Request(method, url))

    monkeypatch.setattr(outdoor_service, "_request_json", real_request_json)
    monkeypatch.setattr(outdoor_service.httpx, "Client", lambda **kw: BoomClient())
    with pytest.raises(Exception) as excinfo:
        outdoor_service._request_json("GET", "https://routing.example.test/route")
    assert excinfo.value.status_code == 503


def test_destination_validation_and_visibility(world, monkeypatch):
    w, c = world, world["c"]
    monkeypatch.setattr(settings, "ROUTING_PROVIDER", "osrm")
    monkeypatch.setattr(settings, "ROUTING_BASE_URL", "https://routing.example.test")
    monkeypatch.setattr(outdoor_service, "_request_json", lambda m, u, **kw: _osrm_payload())
    # Ambiguous destination.
    assert c.post(_route_url(w), json={**_from(), "to_room_id": w["public_room"]["id"], "to_building_id": w["building"]["id"]}).status_code == 422
    # No destination.
    assert c.post(_route_url(w), json=_from()).status_code == 422
    # Building without coordinates.
    assert c.post(_route_url(w), json={**_from(), "to_building_id": w["no_coord"]["id"]}).status_code == 422
    # Restricted room hidden from anonymous callers (provider never consulted).
    assert c.post(_route_url(w), json={**_from(), "to_room_id": w["staff_room"]["id"]}).status_code == 404
    # Raw coordinates destination works.
    assert c.post(_route_url(w), json={**_from(), "to_latitude": -8.95, "to_longitude": 33.42}).status_code == 200


def test_nearest_building_uses_haversine_only_for_nearest(world):
    w, c = world, world["c"]
    url = f"/api/v1/campuses/{w['campus']['id']}/navigation/nearest-building"
    r = c.get(url, params={"latitude": -8.9415, "longitude": 33.4172})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["building_id"] == w["building"]["id"]
    assert body["distance_m"] == pytest.approx(0.0, abs=0.01)
    assert c.get(url, params={"latitude": -8.0, "longitude": 33.0}).status_code == 200
