"""Phase 2 (Compass): register/login/refresh rotation/verify/reset flows.

Email delivery is captured by monkeypatching services.auth.send_email, so
tests exercise real token generation/hashing without an SMTP server.
"""

import re

import pytest

import app.services.auth as auth_service


@pytest.fixture()
def sent_mail(monkeypatch):
    captured = []
    monkeypatch.setattr(auth_service, "send_email", lambda to, subject, body: captured.append((to, body)) or True)
    return captured


def _token_from_mail(mail, kind):
    body = next(b for _, b in mail if kind in b)
    return re.search(r"token=([\w-]+)", body).group(1)


def _register(client, email="asha@must.ac.tz", **overrides):
    payload = {
        "full_name": "Asha Juma",
        "email": email,
        "password": "Password!123",
        "confirm_password": "Password!123",
        "role": "STUDENT",
    }
    payload.update(overrides)
    return client.post("/api/v1/auth/register", json=payload)


def _login(client, email="asha@must.ac.tz", password="Password!123"):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def test_register_rejects_admin_and_password_mismatch(client, sent_mail):
    c, _ = client
    assert _register(c, role="ADMIN").status_code == 422
    assert _register(c, confirm_password="Different!123").status_code == 422


def test_register_login_and_refresh_rotation_with_reuse_detection(client, sent_mail):
    c, _ = client
    r = _register(c)
    assert r.status_code == 201, r.text
    assert r.json()["email_verified_at"] is None
    assert _register(c).status_code == 409  # duplicate email

    pair = _login(c)
    assert pair.status_code == 200, pair.text
    pair = pair.json()
    assert pair["access_token"] and pair["refresh_token"]

    rotated = c.post("/api/v1/auth/refresh", json={"refresh_token": pair["refresh_token"]})
    assert rotated.status_code == 200, rotated.text
    rotated = rotated.json()
    assert rotated["refresh_token"] != pair["refresh_token"]

    # Reusing the rotated-out token fouls the whole family...
    assert c.post("/api/v1/auth/refresh", json={"refresh_token": pair["refresh_token"]}).status_code == 401
    # ...so the successor is dead too.
    assert c.post("/api/v1/auth/refresh", json={"refresh_token": rotated["refresh_token"]}).status_code == 401


def test_email_verification_flow_and_single_use(client, sent_mail):
    c, _ = client
    assert _register(c).status_code == 201
    token = _token_from_mail(sent_mail, "verify-email")
    assert c.get("/api/v1/auth/verify-email", params={"token": token}).status_code == 200
    # Single-use: second attempt fails.
    assert c.get("/api/v1/auth/verify-email", params={"token": token}).status_code == 400

    pair = _login(c).json()
    me = c.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {pair['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email_verified_at"] is not None


def test_password_reset_revokes_sessions_and_enables_new_password(client, sent_mail):
    c, _ = client
    assert _register(c).status_code == 201
    pair = _login(c).json()

    sent_mail.clear()
    r = c.post("/api/v1/auth/forgot-password", json={"email": "asha@must.ac.tz"})
    assert r.status_code == 200
    # Unknown accounts get the same generic response (no enumeration).
    assert c.post("/api/v1/auth/forgot-password", json={"email": "ghost@must.ac.tz"}).status_code == 200

    token = _token_from_mail(sent_mail, "reset-password")
    r = c.post(
        "/api/v1/auth/reset-password",
        json={"token": token, "new_password": "NewPassword!123", "confirm_password": "NewPassword!123"},
    )
    assert r.status_code == 200, r.text
    # Token is single-use.
    assert (
        c.post(
            "/api/v1/auth/reset-password",
            json={"token": token, "new_password": "NewPassword!123", "confirm_password": "NewPassword!123"},
        ).status_code
        == 400
    )
    # Pre-reset refresh tokens are all revoked.
    assert c.post("/api/v1/auth/refresh", json={"refresh_token": pair["refresh_token"]}).status_code == 401
    # Old password rejected, new password works.
    assert _login(c).status_code == 401
    assert _login(c, password="NewPassword!123").status_code == 200


def test_logout_revokes_refresh_token(client, sent_mail):
    c, _ = client
    assert _register(c).status_code == 201
    pair = _login(c).json()
    assert c.post("/api/v1/auth/logout", json={"refresh_token": pair["refresh_token"]}).status_code == 204
    assert c.post("/api/v1/auth/refresh", json={"refresh_token": pair["refresh_token"]}).status_code == 401
