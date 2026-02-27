# backend/app/core/config.py
import base64
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator


class Settings(BaseSettings):
    # ==========================
    # DB
    # ==========================
    DATABASE_URL: str

    # ==========================
    # Auth
    # ==========================
    JWT_SECRET: str
    JWT_ALG: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 720

    # ==========================
    # CORS
    # ==========================
    CORS_ORIGINS: str = "http://localhost:5173"

    # ==========================
    # Crypto vault (AES-256-GCM key)
    # ==========================
    EMAIL_CRED_KEY_BASE64: str

    # ==========================
    # Env / Logs
    # ==========================
    NODE_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    LOG_FILE: str = "logs/app.log"

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",  # ✅ ignora variables extra (Prisma, PORT, etc.)
    )

    @field_validator("EMAIL_CRED_KEY_BASE64")
    @classmethod
    def validate_email_key(cls, v: str) -> str:
        try:
            decoded = base64.b64decode(v)
        except Exception as e:
            raise ValueError(f"EMAIL_CRED_KEY_BASE64 no es base64 válido: {e}")

        if len(decoded) != 32:
            raise ValueError("EMAIL_CRED_KEY_BASE64 debe decodificar a 32 bytes (AES-256)")
        return v


settings = Settings()