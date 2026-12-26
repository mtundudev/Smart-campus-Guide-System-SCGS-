"""Phase 3 (Compass): tenancy — universities/campuses/memberships/isolation."""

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


def _make_university(c, headers, name="Mbeya University of Science and Technology", short_name="MUST"):
    r = c.post(
        "/api/v1/universities",
        json={"name": name, "short_name": short_name, "country": "Tanzania", "region": "Mbeya"},
        headers=headers,
    )
    assert r.status_code == 201, r.text
    return r.json()


def _make_campus(c, headers, university_id, name="Main Campus"):
    r = c.post("/api/v1/campuses", json={"university_id": university_id, "name": name}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def test_only_super_admin_manages_universities_and_campuses(client, sent_mail):
    c, SessionLocal = client
    _db_user(SessionLocal, "root@must.ac.tz", is_super_admin=True, verified=True)
    _db_user(SessionLocal, "plain@must.ac.tz")
    super_h = _headers(c, "root@must.ac.tz")
    plain_h = _headers(c, "plain@must.ac.tz")

    assert c.post("/api/v1/universities", json={"name": "X", "short_name": "X", "country": "TZ"}, headers=plain_h).status_code == 403
    uni = _make_university(c, super_h)
    assert c.post("/api/v1/campuses", json={"university_id": uni["id"], "name": "Main"}, headers=plain_h).status_code == 403
    campus = _make_campus(c, super_h, uni["id"])
    # Reads are available to any authenticated user; writes are not.
    assert c.get("/api/v1/universities", headers=plain_h).status_code == 200
    assert c.get(f"/api/v1/campuses/{campus['id']}", headers=plain_h).status_code == 200
    assert c.put(f"/api/v1/campuses/{campus['id']}", json={"name": "Hijacked"}, headers=plain_h).status_code == 403


def test_legacy_admin_role_is_super_admin_shim(client, sent_mail):
    c, SessionLocal = client
    _db_user(SessionLocal, "legacy@must.ac.tz", role=RoleEnum.admin)
    legacy_h = _headers(c, "legacy@must.ac.tz")
    assert _make_university(c, legacy_h)["short_name"] == "MUST"


def test_super_admin_creates_campus_admin_and_tenant_isolation(client, sent_mail):
    c, SessionLocal = client
    _db_user(SessionLocal, "root@must.ac.tz", is_super_admin=True, verified=True)
    super_h = _headers(c, "root@must.ac.tz")
    uni = _make_university(c, super_h)
    campus_a = _make_campus(c, super_h, uni["id"], "Main Campus")
    campus_b = _make_campus(c, super_h, uni["id"], "Satellite Campus")

    created = c.post(
        "/api/v1/admin/campus-admins",
        json={"campus_id": campus_a["id"], "full_name": "Campus Admin A", "email": "admin.a@must.ac.tz", "password": "Password!123"},
        headers=super_h,
    )
    assert created.status_code == 201, created.text
    assert created.json()["role"] == "CAMPUS_ADMIN"
    assert created.json()["status"] == "APPROVED"

    admin_a_h = _headers(c, "admin.a@must.ac.tz")
    # Campus admin A manages campus A only — never campus B.
    assert c.put(f"/api/v1/campuses/{campus_a['id']}", json={"address": "New address"}, headers=admin_a_h).status_code == 200
    assert c.put(f"/api/v1/campuses/{campus_b['id']}", json={"address": "Hijacked"}, headers=admin_a_h).status_code == 403
    assert c.get(f"/api/v1/campuses/{campus_b['id']}/memberships", headers=admin_a_h).status_code == 403
    # Non-super users cannot mint campus admins.
    assert (
        c.post(
            "/api/v1/admin/campus-admins",
            json={"campus_id": campus_b["id"], "full_name": "Eve", "email": "eve@must.ac.tz", "password": "Password!123"},
            headers=admin_a_h,
        ).status_code
        == 403
    )


def test_membership_request_and_approval_requires_verified_email(client, sent_mail):
    c, SessionLocal = client
    _db_user(SessionLocal, "root@must.ac.tz", is_super_admin=True, verified=True)
    super_h = _headers(c, "root@must.ac.tz")
    uni = _make_university(c, super_h)
    campus = _make_campus(c, super_h, uni["id"])
    c.post(
        "/api/v1/admin/campus-admins",
        json={"campus_id": campus["id"], "full_name": "Campus Admin", "email": "admin@must.ac.tz", "password": "Password!123"},
        headers=super_h,
    )
    admin_h = _headers(c, "admin@must.ac.tz")

    # Student registers (unverified), requests STUDENT membership -> PENDING.
    r = c.post(
        "/api/v1/auth/register",
        json={"full_name": "Sara Student", "email": "sara@must.ac.tz", "password": "Password!123", "confirm_password": "Password!123", "role": "STUDENT"},
    )
    assert r.status_code == 201, r.text
    sara_h = _headers(c, "sara@must.ac.tz")
    # Self-service cannot request CAMPUS_ADMIN.
    assert c.post(f"/api/v1/campuses/{campus['id']}/memberships/request", json={"role": "CAMPUS_ADMIN"}, headers=sara_h).status_code == 422
    req = c.post(f"/api/v1/campuses/{campus['id']}/memberships/request", json={"role": "STUDENT"}, headers=sara_h)
    assert req.status_code == 201, req.text
    membership_id = req.json()["id"]
    assert req.json()["status"] == "PENDING"

    # Approval blocked while Sara's email is unverified.
    assert c.patch(f"/api/v1/campuses/{campus['id']}/memberships/{membership_id}", json={"status": "APPROVED"}, headers=admin_h).status_code == 422
    # Sara cannot approve herself even after verification.
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == "sara@must.ac.tz").first()
        user.email_verified_at = utcnow()
        db.commit()
    finally:
        db.close()
    assert c.patch(f"/api/v1/campuses/{campus['id']}/memberships/{membership_id}", json={"status": "APPROVED"}, headers=sara_h).status_code == 403

    approved = c.patch(f"/api/v1/campuses/{campus['id']}/memberships/{membership_id}", json={"status": "APPROVED"}, headers=admin_h)
    assert approved.status_code == 200, approved.text
    mine = c.get("/api/v1/users/me/memberships", headers=sara_h)
    assert mine.status_code == 200
    assert mine.json()[0]["status"] == "APPROVED" and mine.json()[0]["role"] == "STUDENT"


def test_campuses_publicly_readable_but_writes_protected(client, sent_mail):
    """Public search (no account) needs the campus directory readable anonymously."""
    c, SessionLocal = client
    _db_user(SessionLocal, "root@must.ac.tz", is_super_admin=True, verified=True)
    super_h = _headers(c, "root@must.ac.tz")
    uni = _make_university(c, super_h)
    campus = _make_campus(c, super_h, uni["id"])

    listed = c.get("/api/v1/campuses")
    assert listed.status_code == 200, listed.text
    assert any(item["id"] == campus["id"] for item in listed.json())
    assert c.get(f"/api/v1/campuses/{campus['id']}").status_code == 200
    # Writes remain authenticated.
    assert c.post("/api/v1/campuses", json={"university_id": uni["id"], "name": "Anon Campus"}).status_code == 401
    assert c.put(f"/api/v1/campuses/{campus['id']}", json={"name": "Hijacked"}).status_code == 401
