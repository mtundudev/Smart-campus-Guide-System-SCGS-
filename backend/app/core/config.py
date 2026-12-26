from pathlib import Path

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent  # backend/
PROJECT_DIR = BASE_DIR.parent
FRONTEND_DIR = PROJECT_DIR / "frontend"
STATIC_DIR = BASE_DIR / "static"


class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

    APP_ENV: str = "development"
    DEBUG: bool = False
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173,http://127.0.0.1:8000,http://localhost:8000"
    CORS_ALLOW_CREDENTIALS: bool = True

    ADMIN_EMAIL: str = "admin@must.ac.tz"
    ADMIN_PASSWORD: str = "ChangeMeNow!123"
    ADMIN_FULL_NAME: str = "System Administrator"

    LOGIN_RATE_LIMIT_ATTEMPTS: int = 10
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: int = 60

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-helium"
    GEMINI_TRANSCRIBE_MODEL: str = "gemini-transcribe-1"
    AI_RATE_LIMIT_ATTEMPTS: int = 20
    AI_RATE_LIMIT_WINDOW_SECONDS: int = 60
    AI_TIMEOUT_MS: int = 30_000

    # Smart Campus Compass — auth lifecycle (Phase 2). Defaults keep existing
    # deployments valid; tokens are enforced from Phase 2 onwards.
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    EMAIL_VERIFICATION_EXPIRE_MINUTES: int = 60
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    FRONTEND_URL: str = "http://localhost:3000"

    # Email delivery (Phase 2). Blank host = sending disabled (tokens still stored).
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "no-reply@smartcampuscompass.local"
    SMTP_TLS: bool = True

    # File uploads (Phase 5). Stored under UPLOAD_DIR; floor-plan size cap in MB.
    UPLOAD_DIR: str = str(BASE_DIR / "uploads")
    FLOOR_PLAN_MAX_MB: int = 10

    # Outdoor routing (Phase 7). Provider (OSRM/OpenRouteService) is chosen
    # then; until configured, no route is fabricated.
    ROUTING_PROVIDER: str = ""  # "osrm" | "openrouteservice" | "" (unavailable)
    ROUTING_BASE_URL: str = ""
    ROUTING_API_KEY: str = ""
    ROUTING_TIMEOUT_SECONDS: int = 10

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    @model_validator(mode="after")
    def _production_guards(self) -> "Settings":
        """Fail fast on unsafe production config instead of serving insecurely (Phase 10)."""
        if self.APP_ENV.strip().lower() != "production":
            return self
        placeholders = {"", "test-secret-key", "replace-with-a-long-random-secret", "CHANGE_THIS_SECRET_KEY"}
        if self.SECRET_KEY in placeholders or len(self.SECRET_KEY) < 32:
            raise ValueError("production SECRET_KEY must be a strong random value of at least 32 characters")
        if self.ADMIN_PASSWORD == "ChangeMeNow!123":
            raise ValueError("production ADMIN_PASSWORD must be changed from the placeholder")
        if self.DEBUG:
            raise ValueError("DEBUG must be false in production")
        if self.cors_origins_list == ["*"] and self.CORS_ALLOW_CREDENTIALS:
            raise ValueError("production CORS_ORIGINS must list explicit origins when credentials are allowed")
        return self

    @field_validator("CORS_ORIGINS")
    @classmethod
    def normalize_cors_origins(cls, value: str) -> str:
        return value.strip() or "*"

    @property
    def cors_origins_list(self) -> list[str]:
        value = self.CORS_ORIGINS.strip()
        if not value or value == "*":
            return ["*"]
        return [origin.strip() for origin in value.split(",") if origin.strip()]


settings = Settings()
