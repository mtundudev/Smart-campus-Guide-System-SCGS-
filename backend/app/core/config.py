from pathlib import Path

from pydantic import field_validator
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

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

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
