"""Phase 6 (Compass): QR checkpoints + indoor Dijkstra routing."""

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
    c.post(
        "/api/v1/admin/campus-admins",
        json={"campus_id": campus["id"], "full_name": "Admin", "email": "admin@must.ac.tz", "password": "Password!123"},
        headers=super_h,
    )
    admin_h = _headers(c, "admin@must.ac.tz")
    cid = campus["id"]

    def approved(email, role):
        _db_user(SessionLocal, email, verified=True)
        h = _headers(c, email)
        req = c.post(f"/api/v1/campuses/{cid}/memberships/request", json={"role": role}, headers=h).json()
        assert c.patch(f"/api/v1/campuses/{cid}/memberships/{req['id']}", json={"status": "APPROVED"}, headers=admin_h).status_code == 200
        return h

    student_h = approved("sara@must.ac.tz", "STUDENT")
    staff_h = approved("steve@must.ac.tz", "STAFF")

    building = c.post(f"/api/v1/campuses/{cid}/buildings", json={"building_name": "Engineering", "building_code": "ENG", "description": "Block"}, headers=admin_h).json()
    bid = building["id"]
    f1 = c.post(f"/api/v1/campuses/{cid}/buildings/{bid}/floors", json={"floor_name": "Ground", "floor_number": 0}, headers=admin_h).json()
    f2 = c.post(f"/api/v1/campuses/{cid}/buildings/{bid}/floors", json={"floor_name": "First", "floor_number": 1}, headers=admin_h).json()

    def room(floor, name, number, classification):
        r = c.post(
            f"/api/v1/campuses/{cid}/buildings/{bid}/floors/{floor['id']}/rooms",
            json={"room_name": name, "room_number": number, "room_type": "room", "access_classification": classification},
            headers=admin_h,
        )
        assert r.status_code == 201, r.text
        return r.json()

    room_r1 = room(f1, "Public Room", 101, "PUBLIC")
    room_r2 = room(f2, "Lecture B201", 201, "STUDENT_STAFF")
    room_rs = room(f1, "Staff Office", 102, "STAFF_ONLY")
    room_r3 = room(f1, "Stairs-Only Annex", 103, "PUBLIC")

    def node(floor, node_type, x=0.5, y=0.5, room_id=None, label=None):
        payload = {"node_type": node_type, "x": x, "y": y}
        if room_id:
            payload["room_id"] = room_id
        if label:
            payload["label"] = label
        r = c.post(f"/api/v1/campuses/{cid}/buildings/{bid}/floors/{floor['id']}/nodes", json=payload, headers=admin_h)
        assert r.status_code == 201, r.text
        return r.json()

    n = {
        "entrance": node(f1, "ENTRANCE", label="Main Entrance"),
        "corridor1": node(f1, "CORRIDOR"),
        "qr": node(f1, "QR", label="Entrance QR"),
        "stairs1": node(f1, "STAIRS"),
        "elevator1": node(f1, "ELEVATOR"),
        "room1": node(f1, "ROOM", room_id=room_r1["id"]),
        "staff_room": node(f1, "ROOM", room_id=room_rs["id"]),
        "annex": node(f1, "ROOM", room_id=room_r3["id"]),
        "isolated": node(f1, "CORRIDOR", x=0.1, y=0.1),
        "x_node": node(f1, "CORRIDOR", x=0.2, y=0.2),
        "y_node": node(f1, "CORRIDOR", x=0.3, y=0.2),
        "stairs2": node(f2, "STAIRS"),
        "elevator2": node(f2, "ELEVATOR"),
        "corridor2": node(f2, "CORRIDOR"),
        "room2": node(f2, "ROOM", room_id=room_r2["id"]),
    }

    def edge(a, b, distance, **kw):
        payload = {"from_node_id": n[a]["id"], "to_node_id": n[b]["id"], "distance_m": distance}
        payload.update(kw)
        r = c.post(f"/api/v1/campuses/{cid}/navigation/edges", json=payload, headers=admin_h)
        assert r.status_code == 201, r.text
        return r.json()

    edge("entrance", "corridor1", 10)
    edge("qr", "corridor1", 5)
    edge("corridor1", "room1", 8)
    edge("corridor1", "staff_room", 6)
    edge("corridor1", "stairs1", 12)
    edge("corridor1", "elevator1", 14)
    edge("stairs1", "annex", 4, is_accessible=False)
    edge("stairs1", "stairs2", 20, requires_stairs=True, is_accessible=False)
    edge("elevator1", "elevator2", 20)
    edge("stairs2", "corridor2", 8)
    edge("elevator2", "corridor2", 9)
    edge("corridor2", "room2", 7)
    edge("x_node", "y_node", 3, is_bidirectional=False)

    qr = c.post(
        f"/api/v1/campuses/{cid}/buildings/{bid}/floors/{f1['id']}/nodes/{n['qr']['id']}/qr-checkpoints",
        headers=admin_h,
    )
    assert qr.status_code == 201, qr.text
    qr = qr.json()

    return {
        "c": c, "campus": campus, "building": building, "f1": f1, "f2": f2,
        "nodes": n, "rooms": {"r1": room_r1, "r2": room_r2, "rs": room_rs, "r3": room_r3},
        "qr": qr, "admin": admin_h, "student": student_h, "staff": staff_h,
    }


def _qr_base(w):
    return f"/api/v1/campuses/{w['campus']['id']}/buildings/{w['building']['id']}/floors/{w['f1']['id']}"


def _resolve_url(w):
    return f"/api/v1/campuses/{w['campus']['id']}/navigation/qr/resolve"


def _route_url(w):
    return f"/api/v1/campuses/{w['campus']['id']}/navigation/indoor-route"


def test_qr_checkpoint_lifecycle(world):
    w, c = world, world["c"]
    qr = w["qr"]
    assert qr["qr_payload"] and qr["status"] == "ACTIVE"
    # Non-QR node cannot host a checkpoint.
    bad = c.post(f"{_qr_base(w)}/nodes/{w['nodes']['corridor1']['id']}/qr-checkpoints", headers=w["admin"])
    assert bad.status_code == 422
    # Students cannot mint checkpoints.
    assert c.post(f"{_qr_base(w)}/nodes/{w['nodes']['qr']['id']}/qr-checkpoints", headers=w["student"]).status_code == 403

    resolved = c.post(_resolve_url(w), json={"token": qr["qr_payload"]}, headers=w["student"])
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["node"]["node_id"] == w["nodes"]["qr"]["id"]
    assert resolved.json()["node"]["building_id"] == w["building"]["id"]
    assert c.post(_resolve_url(w), json={"token": "garbage"}, headers=w["student"]).status_code == 404

    # Regenerate: old token dies, new one works.
    regen = c.post(f"{_qr_base(w)}/qr-checkpoints/{qr['id']}/regenerate", headers=w["admin"])
    assert regen.status_code == 200, regen.text
    new_token = regen.json()["qr_payload"]
    assert new_token != qr["qr_payload"]
    assert c.post(_resolve_url(w), json={"token": qr["qr_payload"]}, headers=w["student"]).status_code == 404
    assert c.post(_resolve_url(w), json={"token": new_token}, headers=w["student"]).status_code == 200

    # Revoke: token no longer resolves.
    assert c.post(f"{_qr_base(w)}/qr-checkpoints/{qr['id']}/revoke", headers=w["admin"]).status_code == 200
    assert c.post(_resolve_url(w), json={"token": new_token}, headers=w["student"]).status_code == 404


def test_indoor_route_from_qr_multi_floor(world):
    w, c = world, world["c"]
    payload = {"from_qr_token": w["qr"]["qr_payload"], "to_room_id": w["rooms"]["r2"]["id"]}
    r = c.post(_route_url(w), json=payload, headers=w["student"])
    assert r.status_code == 200, r.text
    body = r.json()
    # Shortest path uses the stairs transition (12+20+8 < elevator 14+20+9).
    assert body["requires_stairs"] is True
    assert body["total_distance_m"] == pytest.approx(5 + 12 + 20 + 8 + 7)
    assert body["node_path"][0] == w["nodes"]["qr"]["id"]
    assert body["node_path"][-1] == w["nodes"]["room2"]["id"]
    assert body["destination"]["floor_id"] == w["f2"]["id"]


def test_accessible_route_prefers_elevator(world):
    w, c = world, world["c"]
    payload = {"from_qr_token": w["qr"]["qr_payload"], "to_room_id": w["rooms"]["r2"]["id"], "accessible_only": True}
    r = c.post(_route_url(w), json=payload, headers=w["student"])
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["requires_stairs"] is False
    assert w["nodes"]["elevator1"]["id"] in body["node_path"]
    assert w["nodes"]["stairs1"]["id"] not in body["node_path"]
    assert body["total_distance_m"] == pytest.approx(5 + 14 + 20 + 9 + 7)


def test_no_invented_routes_and_visibility(world):
    w, c = world, world["c"]
    # Accessible-only to the annex (only reachable via a non-accessible edge) -> honest 404.
    r = c.post(_route_url(w), json={"from_qr_token": w["qr"]["qr_payload"], "to_room_id": w["rooms"]["r3"]["id"], "accessible_only": True}, headers=w["student"])
    assert r.status_code == 404
    # ...while the ordinary route exists.
    r = c.post(_route_url(w), json={"from_qr_token": w["qr"]["qr_payload"], "to_room_id": w["rooms"]["r3"]["id"]}, headers=w["student"])
    assert r.status_code == 200, r.text
    # Disconnected node: no route fabricated.
    r = c.post(_route_url(w), json={"from_qr_token": w["qr"]["qr_payload"], "to_node_id": w["nodes"]["isolated"]["id"]}, headers=w["student"])
    assert r.status_code == 404
    # Directed edge is one-way.
    r = c.post(_route_url(w), json={"from_node_id": w["nodes"]["x_node"]["id"], "to_node_id": w["nodes"]["y_node"]["id"]}, headers=w["student"])
    assert r.status_code == 200
    r = c.post(_route_url(w), json={"from_node_id": w["nodes"]["y_node"]["id"], "to_node_id": w["nodes"]["x_node"]["id"]}, headers=w["student"])
    assert r.status_code == 404
    # STAFF_ONLY destination is hidden from students, visible to staff.
    r = c.post(_route_url(w), json={"from_qr_token": w["qr"]["qr_payload"], "to_room_id": w["rooms"]["rs"]["id"]}, headers=w["student"])
    assert r.status_code == 404
    r = c.post(_route_url(w), json={"from_qr_token": w["qr"]["qr_payload"], "to_room_id": w["rooms"]["rs"]["id"]}, headers=w["staff"])
    assert r.status_code == 200, r.text


def test_list_checkpoints_for_floor(world):
    w, c = world, world["c"]
    listed = c.get(f"{_qr_base(w)}/qr-checkpoints", headers=w["admin"])
    assert listed.status_code == 200, listed.text
    assert [cp["id"] for cp in listed.json()] == [w["qr"]["id"]]
    assert all("qr_payload" not in cp for cp in listed.json())
    assert c.get(f"{_qr_base(w)}/qr-checkpoints", headers=w["student"]).status_code == 403
