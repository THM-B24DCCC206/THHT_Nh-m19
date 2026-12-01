import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _parse_backoff(raw: str) -> list[float]:
    values: list[float] = []
    for part in raw.split(","):
        part = part.strip()
        if part:
            values.append(float(part))
    return values or [1.0, 2.0]


FINANCE_SERVICE_URL = os.getenv("FINANCE_SERVICE_URL", "http://localhost:8001").rstrip("/")
LMS_SERVICE_URL = os.getenv("LMS_SERVICE_URL", "http://localhost:8002").rstrip("/")
NOTIFICATION_SERVICE_URL = os.getenv("NOTIFICATION_SERVICE_URL", "http://localhost:8003").rstrip("/")

DESTINATION_ENDPOINTS = {
    "finance": f"{FINANCE_SERVICE_URL}/api/finance/events",
    "lms": f"{LMS_SERVICE_URL}/api/lms/events",
    "notification": f"{NOTIFICATION_SERVICE_URL}/api/notification/events",
}

MAX_RETRIES = int(os.getenv("MAX_RETRIES", "3"))
RETRY_BACKOFF_SECONDS = _parse_backoff(os.getenv("RETRY_BACKOFF_SECONDS", "1,2"))
REQUEST_TIMEOUT = float(os.getenv("REQUEST_TIMEOUT", "2.0"))

_db_path_raw = os.getenv("DB_PATH", "middleware.db")
DB_PATH = str((BASE_DIR / _db_path_raw).resolve()) if not Path(_db_path_raw).is_absolute() else _db_path_raw

ROUTING_RULES_PATH = BASE_DIR / "routing_rules.json"

MIDDLEWARE_HOST = os.getenv("MIDDLEWARE_HOST", "0.0.0.0")
MIDDLEWARE_PORT = int(os.getenv("MIDDLEWARE_PORT", "8000"))
