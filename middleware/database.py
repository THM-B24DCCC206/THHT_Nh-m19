import json
import sqlite3
from datetime import datetime, timezone, timedelta
from typing import Any

import config

VN_TZ = timezone(timedelta(hours=7))


def now_iso() -> str:
    return datetime.now(VN_TZ).isoformat(timespec="seconds")


def get_connection(db_path: str | None = None) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path or config.DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: str | None = None) -> None:
    with get_connection(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT NOT NULL,
                event_type TEXT,
                rule_id TEXT,
                destination TEXT NOT NULL,
                attempt INTEGER NOT NULL,
                status TEXT NOT NULL,
                http_status INTEGER,
                error_message TEXT,
                latency_ms REAL,
                is_replay INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS dlq_messages (
                dlq_id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT NOT NULL,
                event_type TEXT,
                destination TEXT NOT NULL,
                reason_type TEXT NOT NULL,
                error_message TEXT NOT NULL,
                attempts INTEGER NOT NULL,
                raw_message TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'PENDING',
                created_at TEXT NOT NULL,
                replayed_at TEXT
            )
            """
        )
        conn.commit()


def insert_audit_log(
    *,
    event_id: str,
    event_type: str | None,
    rule_id: str | None,
    destination: str,
    attempt: int,
    status: str,
    http_status: int | None = None,
    error_message: str | None = None,
    latency_ms: float | None = None,
    is_replay: bool = False,
    db_path: str | None = None,
) -> int:
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO audit_logs (
                event_id, event_type, rule_id, destination, attempt,
                status, http_status, error_message, latency_ms, is_replay, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                event_type,
                rule_id,
                destination,
                attempt,
                status,
                http_status,
                error_message,
                latency_ms,
                1 if is_replay else 0,
                now_iso(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def query_audit_logs(
    *,
    event_id: str | None = None,
    destination: str | None = None,
    status: str | None = None,
    limit: int = 100,
    db_path: str | None = None,
) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if event_id:
        clauses.append("event_id = ?")
        params.append(event_id)
    if destination:
        clauses.append("destination = ?")
        params.append(destination)
    if status:
        clauses.append("status = ?")
        params.append(status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"SELECT * FROM audit_logs {where_sql} ORDER BY id DESC LIMIT ?"
    params.append(limit)

    with get_connection(db_path) as conn:
        rows = conn.execute(sql, params).fetchall()
    result = []
    for row in rows:
        item = dict(row)
        item["is_replay"] = bool(item["is_replay"])
        result.append(item)
    return result


def insert_dlq_message(
    *,
    event_id: str,
    event_type: str | None,
    destination: str,
    reason_type: str,
    error_message: str,
    attempts: int,
    raw_message: Any,
    db_path: str | None = None,
) -> int:
    raw_str = raw_message if isinstance(raw_message, str) else json.dumps(raw_message, ensure_ascii=False)
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO dlq_messages (
                event_id, event_type, destination, reason_type,
                error_message, attempts, raw_message, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
            """,
            (
                event_id,
                event_type,
                destination,
                reason_type,
                error_message,
                attempts,
                raw_str,
                now_iso(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def _deserialize_dlq_row(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    try:
        item["raw_message"] = json.loads(item["raw_message"])
    except (TypeError, ValueError):
        pass
    return item


def query_dlq_messages(
    *,
    status: str | None = None,
    event_id: str | None = None,
    destination: str | None = None,
    limit: int = 100,
    db_path: str | None = None,
) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if status:
        clauses.append("status = ?")
        params.append(status)
    if event_id:
        clauses.append("event_id = ?")
        params.append(event_id)
    if destination:
        clauses.append("destination = ?")
        params.append(destination)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"SELECT * FROM dlq_messages {where_sql} ORDER BY dlq_id DESC LIMIT ?"
    params.append(limit)

    with get_connection(db_path) as conn:
        rows = conn.execute(sql, params).fetchall()
    return [_deserialize_dlq_row(row) for row in rows]


def get_dlq_message(dlq_id: int, db_path: str | None = None) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM dlq_messages WHERE dlq_id = ?", (dlq_id,)).fetchone()
    return _deserialize_dlq_row(row) if row else None


def update_dlq_replay_result(
    *,
    dlq_id: int,
    status: str,
    error_message: str | None = None,
    raw_message: Any | None = None,
    db_path: str | None = None,
) -> None:
    fields = ["status = ?", "replayed_at = ?"]
    params: list[Any] = [status, now_iso()]
    if error_message is not None:
        fields.append("error_message = ?")
        params.append(error_message)
    if raw_message is not None:
        raw_str = raw_message if isinstance(raw_message, str) else json.dumps(raw_message, ensure_ascii=False)
        fields.append("raw_message = ?")
        params.append(raw_str)
    params.append(dlq_id)

    with get_connection(db_path) as conn:
        conn.execute(f"UPDATE dlq_messages SET {', '.join(fields)} WHERE dlq_id = ?", params)
        conn.commit()


def get_summary_counts(db_path: str | None = None) -> dict[str, int]:
    with get_connection(db_path) as conn:
        total_logs = conn.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
        total_dlq = conn.execute("SELECT COUNT(*) FROM dlq_messages").fetchone()[0]
        pending_dlq = conn.execute(
            "SELECT COUNT(*) FROM dlq_messages WHERE status = 'PENDING'"
        ).fetchone()[0]
        replayed_dlq = conn.execute(
            "SELECT COUNT(*) FROM dlq_messages WHERE status = 'REPLAYED_SUCCESS'"
        ).fetchone()[0]
    return {
        "total_logs": total_logs,
        "total_dlq": total_dlq,
        "pending_dlq": pending_dlq,
        "replayed_dlq": replayed_dlq,
    }
