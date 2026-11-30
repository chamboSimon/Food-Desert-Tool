from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


# Resolve .env relative to the backend folder so startup does not depend on the working directory.
BASE_DIR = Path(__file__).resolve().parent.parent


# Read the database URL from configuration instead of hard-coding connection credentials.
class Settings(BaseSettings):
    database_url: str

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings() # type: ignore[call-arg]