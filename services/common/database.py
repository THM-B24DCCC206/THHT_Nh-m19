from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

VN_TZ = timezone(timedelta(hours=7))


def now_iso() -> str:
    return datetime.now(VN_TZ).isoformat(timespec="seconds")


def get_connection(db_path: str | Path) -> sqlite3.Connection:
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: str | Path) -> None:
    with get_connection(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS received_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT NOT NULL UNIQUE,
                event_type TEXT NOT NULL,
                student_id TEXT,
                course_code TEXT,
                action TEXT NOT NULL,
                domain_status TEXT NOT NULL,
                summary TEXT NOT NULL,
                attempt INTEGER NOT NULL DEFAULT 1,
                is_replay INTEGER NOT NULL DEFAULT 0,
                replay_count INTEGER NOT NULL DEFAULT 0,
                payload TEXT NOT NULL,
                domain_data TEXT NOT NULL,
                received_at TEXT NOT NULL,
                last_seen_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def _deserialize_row(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    item["is_replay"] = bool(item["is_replay"])
    for json_field in ("payload", "domain_data"):
        try:
            item[json_field] = json.loads(item[json_field])
        except (TypeError, ValueError):
            pass
    return item


def record_event_idempotent(
    db_path: str | Path,
    *,
    event_id: str,
    event_type: str,
    student_id: str | None,
    course_code: str | None,
    action: str,
    domain_status: str,
    summary: str,
    attempt: int,
    is_replay: bool,
    payload: dict[str, Any],
    domain_data: dict[str, Any],
) -> tuple[dict[str, Any], bool]:
    """
    Lưu bản ghi sự kiện với bảo đảm Idempotency theo `event_id`.
    Trả về `(record_dict, is_duplicate)`.
    """
    init_db(db_path)
    timestamp = now_iso()
    payload_str = json.dumps(payload, ensure_ascii=False)
    domain_str = json.dumps(domain_data, ensure_ascii=False)

    with get_connection(db_path) as conn:
        existing = conn.execute(
            "SELECT * FROM received_events WHERE event_id = ?",
            (event_id,),
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE received_events
                SET replay_count = replay_count + 1, last_seen_at = ?
                WHERE event_id = ?
                """,
                (timestamp, event_id),
            )
            conn.commit()
            updated = conn.execute(
                "SELECT * FROM received_events WHERE event_id = ?",
                (event_id,),
            ).fetchone()
            assert updated is not None
            return _deserialize_row(updated), True

        try:
            cur = conn.execute(
                """
                INSERT INTO received_events (
                    event_id, event_type, student_id, course_code,
                    action, domain_status, summary, attempt, is_replay,
                    replay_count, payload, domain_data, received_at, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                """,
                (
                    event_id,
                    event_type,
                    student_id,
                    course_code,
                    action,
                    domain_status,
                    summary,
                    attempt,
                    1 if is_replay else 0,
                    payload_str,
                    domain_str,
                    timestamp,
                    timestamp,
                ),
            )
            conn.commit()
            inserted = conn.execute(
                "SELECT * FROM received_events WHERE id = ?",
                (cur.lastrowid,),
            ).fetchone()
            assert inserted is not None
            return _deserialize_row(inserted), False
        except sqlite3.IntegrityError:
            conn.execute(
                """
                UPDATE received_events
                SET replay_count = replay_count + 1, last_seen_at = ?
                WHERE event_id = ?
                """,
                (timestamp, event_id),
            )
            conn.commit()
            existing_row = conn.execute(
                "SELECT * FROM received_events WHERE event_id = ?",
                (event_id,),
            ).fetchone()
            assert existing_row is not None
            return _deserialize_row(existing_row), True


def query_records(
    db_path: str | Path,
    *,
    event_id: str | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    init_db(db_path)
    clauses: list[str] = []
    params: list[Any] = []
    if event_id:
        clauses.append("event_id = ?")
        params.append(event_id)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"SELECT * FROM received_events {where_sql} ORDER BY id DESC LIMIT ?"
    params.append(limit)

    with get_connection(db_path) as conn:
        rows = conn.execute(sql, params).fetchall()
    return [_deserialize_row(row) for row in rows]


def count_records(db_path: str | Path) -> int:
    init_db(db_path)
    with get_connection(db_path) as conn:
        return int(conn.execute("SELECT COUNT(*) FROM received_events").fetchone()[0])


def clear_records(db_path: str | Path) -> int:
    init_db(db_path)
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM received_events")
        conn.commit()
        return int(cur.rowcount)

