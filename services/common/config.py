from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

SERVICES_DIR = Path(__file__).resolve().parent.parent
load_dotenv(SERVICES_DIR / ".env")


def get_service_runtime_config(
    *,
    env_prefix: str,
    default_host: str,
    default_port: int,
    default_db_path: Path,
) -> tuple[str, int, Path]:
    host = os.getenv(f"{env_prefix}_HOST", os.getenv("SERVICES_HOST", default_host))
    port = int(os.getenv(f"{env_prefix}_PORT", str(default_port)))
    db_raw = os.getenv(f"{env_prefix}_DB_PATH", "")
    if db_raw.strip():
        candidate = Path(db_raw.strip())
        db_path = candidate if candidate.is_absolute() else (SERVICES_DIR / candidate).resolve()
    else:
        db_path = default_db_path
    return host, port, db_path

