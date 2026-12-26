"""Phase 5 (Compass): floor-plan uploads, PDF rendering path, node/edge graph."""

import io

import pytest
from PIL import Image

import app.services.auth as auth_service
import app.services.floor_plans as floor_plan_service
from app.core.config import settings
from app.core.security import Hash
from app.models._timestamps import utcnow
from app.models.user import RoleEnum, User


@pytest.fixture()
def sent_mail(monkeypatch):
    captured = []
    monkeypatch.setattr(auth_service, "send_email", lambda to, subject, body: captured.append((to, body)) or True)
    return captured


@pytest.fixture()
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    return tmp_path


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


def _png_bytes(size=(320, 200)):
    buffer = io.BytesIO()
    Image.new("RGB", size, "white").save(buffer, format="PNG")
    return buffer.getvalue()


@pytest.fixture()
def world(client, sent_mail, upload_dir):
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
    admin_h = _headers(c, "admin.a@must.ac.tz")

    # Approved student member (verified so membership approval is allowed).
    _db_user(SessionLocal, "sara@must.ac.tz", verified=True)
    sara_h = _headers(c, "sara@must.ac.tz")
    req = c.post(f"/api/v1/campuses/{campus['id']}/memberships/request", json={"role": "STUDENT"}, headers=sara_h).json()
    assert c.patch(f"/api/v1/campuses/{campus['id']}/memberships/{req['id']}", json={"status": "APPROVED"}, headers=admin_h).status_code == 200
    _db_user(SessionLocal, "outsider@must.ac.tz")
    outsider_h = _headers(c, "outsider@must.ac.tz")

    building = c.post(f"/api/v1/campuses/{campus['id']}/buildings", json={"building_name": "Engineering", "building_code": "ENG", "description": "Block"}, headers=admin_h).json()
    floor1 = c.post(f"/api/v1/campuses/{campus['id']}/buildings/{building['id']}/floors", json={"floor_name": "Ground", "floor_number": 0}, headers=admin_h).json()
    floor2 = c.post(f"/api/v1/campuses/{campus['id']}/buildings/{building['id']}/floors", json={"floor_name": "First", "floor_number": 1}, headers=admin_h).json()
    room = c.post(
        f"/api/v1/campuses/{campus['id']}/buildings/{building['id']}/floors/{floor1['id']}/rooms",
        json={"room_name": "B201 Lecture", "room_number": 201, "room_type": "lecture", "access_classification": "PUBLIC"},
        headers=admin_h,
    ).json()
    return {
        "c": c, "campus": campus, "campus2": campus2, "building": building,
        "floor1": floor1, "floor2": floor2, "room": room,
        "admin": admin_h, "super": super_h, "student": sara_h, "outsider": outsider_h,
    }


def _plans_url(w):
    return f"/api/v1/campuses/{w['campus']['id']}/buildings/{w['building']['id']}/floors/{w['floor1']['id']}/floor-plans"


def _nodes_url(w, floor=None):
    floor = floor or w["floor1"]
    return f"/api/v1/campuses/{w['campus']['id']}/buildings/{w['building']['id']}/floors/{floor['id']}/nodes"


def test_png_upload_list_and_image_access(world):
    w, c = world, world["c"]
    r = c.post(_plans_url(w), files={"file": ("plan.png", _png_bytes(), "image/png")}, headers=w["admin"])
    assert r.status_code == 201, r.text
    plan = r.json()
    assert plan["file_type"] == "PNG" and plan["width_px"] == 320 and plan["height_px"] == 200 and plan["version"] == 1

    listed = c.get(_plans_url(w), headers=w["student"])
    assert listed.status_code == 200 and len(listed.json()) == 1

    img = c.get(f"{_plans_url(w)}/{plan['id']}/image", headers=w["student"])
    assert img.status_code == 200 and img.headers["content-type"] == "image/png"
    # Non-member and anonymous users cannot fetch plan images.
    assert c.get(f"{_plans_url(w)}/{plan['id']}/image", headers=w["outsider"]).status_code == 403
    assert c.get(f"{_plans_url(w)}/{plan['id']}/image").status_code == 401


def test_upload_validation_and_permissions(world, monkeypatch):
    w, c = world, world["c"]
    # Non-managers cannot upload.
    assert c.post(_plans_url(w), files={"file": ("plan.png", _png_bytes(), "image/png")}, headers=w["student"]).status_code == 403
    # Wrong extension and spoofed content are rejected.
    assert c.post(_plans_url(w), files={"file": ("notes.txt", b"hello", "text/plain")}, headers=w["admin"]).status_code == 415
    assert c.post(_plans_url(w), files={"file": ("fake.png", b"not a png", "image/png")}, headers=w["admin"]).status_code == 415
    # Size cap.
    monkeypatch.setattr(settings, "FLOOR_PLAN_MAX_MB", 0)
    assert c.post(_plans_url(w), files={"file": ("plan.png", _png_bytes(), "image/png")}, headers=w["admin"]).status_code == 413


def test_pdf_upload_renders_png_and_keeps_source(world, monkeypatch, upload_dir):
    w, c = world, world["c"]

    def fake_render(pdf_path, png_path):
        Image.new("RGB", (400, 300), "white").save(png_path, format="PNG")
        return 400, 300, 2

    monkeypatch.setattr(floor_plan_service, "render_pdf_first_page", fake_render)
    r = c.post(_plans_url(w), files={"file": ("plan.pdf", b"%PDF-1.4 fake", "application/pdf")}, headers=w["admin"])
    assert r.status_code == 201, r.text
    plan = r.json()
    assert plan["file_type"] == "PDF" and plan["page_count"] == 2 and plan["width_px"] == 400
    img = c.get(f"{_plans_url(w)}/{plan['id']}/image", headers=w["admin"])
    assert img.status_code == 200 and img.headers["content-type"] == "image/png"


def test_real_pdf_rendering_when_pymupdf_available(world, upload_dir):
    fitz = pytest.importorskip("fitz")
    w, c = world, world["c"]
    doc = fitz.open()
    doc.new_page(width=612, height=792)
    pdf_bytes = doc.tobytes()
    doc.close()
    r = c.post(_plans_url(w), files={"file": ("plan.pdf", pdf_bytes, "application/pdf")}, headers=w["admin"])
    assert r.status_code == 201, r.text
    assert r.json()["width_px"] > 0 and r.json()["page_count"] == 1


def test_nodes_and_edges_including_multi_floor(world):
    w, c = world, world["c"]
    # ROOM node requires a room on the same floor.
    assert c.post(_nodes_url(w), json={"node_type": "ROOM", "x": 0.5, "y": 0.5}, headers=w["admin"]).status_code == 422
    room_node = c.post(_nodes_url(w), json={"node_type": "ROOM", "room_id": w["room"]["id"], "x": 0.5, "y": 0.5}, headers=w["admin"])
    assert room_node.status_code == 201, room_node.text
    corridor = c.post(_nodes_url(w), json={"node_type": "CORRIDOR", "x": 0.6, "y": 0.5}, headers=w["admin"]).json()
    stairs1 = c.post(_nodes_url(w), json={"node_type": "STAIRS", "x": 0.9, "y": 0.9}, headers=w["admin"]).json()
    stairs2 = c.post(_nodes_url(w, w["floor2"]), json={"node_type": "STAIRS", "x": 0.9, "y": 0.9}, headers=w["admin"]).json()

    edges = f"/api/v1/campuses/{w['campus']['id']}/navigation/edges"
    e1 = c.post(edges, json={"from_node_id": room_node.json()["id"], "to_node_id": corridor["id"], "distance_m": 12.5}, headers=w["admin"])
    assert e1.status_code == 201, e1.text
    # Reverse duplicate is a conflict.
    assert c.post(edges, json={"from_node_id": corridor["id"], "to_node_id": room_node.json()["id"], "distance_m": 12.5}, headers=w["admin"]).status_code == 409
    # Multi-floor stairs edge.
    e2 = c.post(edges, json={"from_node_id": stairs1["id"], "to_node_id": stairs2["id"], "distance_m": 30.0, "requires_stairs": True, "is_accessible": False}, headers=w["admin"])
    assert e2.status_code == 201, e2.text
    assert e2.json()["requires_stairs"] is True

    listed = c.get(edges, headers=w["student"])
    assert listed.status_code == 200 and len(listed.json()) == 2
    # Non-manager cannot add edges.
    assert c.post(edges, json={"from_node_id": corridor["id"], "to_node_id": stairs1["id"], "distance_m": 5.0}, headers=w["student"]).status_code == 403


def test_edge_to_other_campus_node_is_hidden(world):
    w, c = world, world["c"]
    # Node in campus 2 (created by super admin).
    b2 = c.post(f"/api/v1/campuses/{w['campus2']['id']}/buildings", json={"building_name": "Other", "building_code": "OTH", "description": "x"}, headers=w["super"]).json()
    f2 = c.post(f"/api/v1/campuses/{w['campus2']['id']}/buildings/{b2['id']}/floors", json={"floor_name": "G"}, headers=w["super"]).json()
    foreign = c.post(
        f"/api/v1/campuses/{w['campus2']['id']}/buildings/{b2['id']}/floors/{f2['id']}/nodes",
        json={"node_type": "CORRIDOR", "x": 0.1, "y": 0.1},
        headers=w["super"],
    ).json()
    mine = c.post(_nodes_url(w), json={"node_type": "CORRIDOR", "x": 0.2, "y": 0.2}, headers=w["admin"]).json()
    edges = f"/api/v1/campuses/{w['campus']['id']}/navigation/edges"
    r = c.post(edges, json={"from_node_id": mine["id"], "to_node_id": foreign["id"], "distance_m": 5.0}, headers=w["admin"])
    assert r.status_code == 404
