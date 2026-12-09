from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    DATABASE_URL: str = "sqlite+aiosqlite:///./stt_local.db"

    STT_PROVIDER: Literal["faster-whisper", "gemini-live"] = "faster-whisper"
    WHISPER_MODEL: str = "small"
    WHISPER_DEVICE: str = "cpu"
    WHISPER_COMPUTE_TYPE: str = "int8"

    VAD_SILENCE_MS: int = 700
    PARTIAL_INTERVAL_MS: int = 1000
    MAX_UTTERANCE_MS: int = 20000

    GEMINI_API_KEY: str = ""
    GEMINI_LIVE_MODEL: str = ""


settings = Settings()
