"""Phase 10: production-configuration guards + deployment-artifact checks."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from app.core.config import Settings

STRONG_SECRET = "x" * 48


def _settings(**overrides):
    base = {
        "_env_file": None,
        "DATABASE_URL": "postgresql://u:p@db:5432/scgs",
        "SECRET_KEY": STRONG_SECRET,
        "APP_ENV": "production",
        "CORS_ORIGINS": "https://campus.example.ac.tz",
        "ADMIN_PASSWORD": "A-Strong-Different-Password!123",
    }
    base.update(overrides)
    return Settings(**base)


def test_production_accepts_strong_config():
    settings = _settings()
    assert settings.APP_ENV == "production"


def test_production_rejects_weak_secret():
    with pytest.raises(ValidationError):
        _settings(SECRET_KEY="short")
    with pytest.raises(ValidationError):
        _settings(SECRET_KEY="test-secret-key")


def test_production_rejects_placeholder_admin_password_and_debug():
    with pytest.raises(ValidationError):
        _settings(ADMIN_PASSWORD="ChangeMeNow!123")
    with pytest.raises(ValidationError):
        _settings(DEBUG=True)


def test_production_rejects_wildcard_cors_with_credentials():
    with pytest.raises(ValidationError):
        _settings(CORS_ORIGINS="*")


def test_development_mode_unaffected(monkeypatch):
    monkeypatch.delenv("SECRET_KEY", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, DATABASE_URL="postgresql://u:p@db:5432/scgs")
    # Dev mode with a short secret still constructs (local convenience only).
    dev = Settings(_env_file=None, DATABASE_URL="postgresql://u:p@db:5432/scgs", SECRET_KEY="dev", APP_ENV="development")
    assert dev.APP_ENV == "development"


def test_compose_is_parametrized_and_has_all_services():
    compose = (Path(__file__).resolve().parents[2] / "docker-compose.yml").read_text()
    assert "postgis/postgis:16" in compose
    assert "frontend-vite:" in compose
    assert "${POSTGRES_PASSWORD" in compose
    # No literal credential assignments for the database service.
    assert "POSTGRES_PASSWORD: scgs" not in compose
    assert "POSTGRES_PASSWORD: ${" in compose
