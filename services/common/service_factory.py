from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Literal

from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from common import database
from common.fault_injector import FaultInjector

ALLOWED_EVENT_TYPES = {
    "registration.created",
    "payment.completed",
    "registration.cancelled",
}


@dataclass(frozen=True)
class DomainOutcome:
    action: str
    domain_status: str
    message: str
    domain_data: dict[str, Any]


class DomainValidationError(Exception):
    """Lỗi nghiệp vụ / dữ liệu không hợp lệ (trả HTTP 400 để Middleware đẩy thẳng DLQ)."""


class FaultModeRequest(BaseModel):
    mode: Literal["NORMAL", "TRANSIENT_FAIL", "PERSISTENT_FAIL"]
    fail_times: int | None = Field(default=None, ge=1)


def _validate_event_envelope(raw_body: bytes) -> tuple[dict[str, Any] | None, str | None]:
    try:
        data = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        return None, f"Payload không phải JSON hợp lệ: {exc}"

    if not isinstance(data, dict):
        return None, "Body sự kiện phải là một JSON object."

    event_id = data.get("event_id")
    if not isinstance(event_id, str) or not event_id.strip():
        return None, "Thiếu hoặc sai định dạng trường bắt buộc 'event_id'."

    event_type = data.get("event_type")
    if not isinstance(event_type, str) or event_type not in ALLOWED_EVENT_TYPES:
        return (
            None,
            f"Trường 'event_type' không hợp lệ ('{event_type}'). "
            f"Chỉ chấp nhận: {', '.join(sorted(ALLOWED_EVENT_TYPES))}.",
        )

    if "timestamp" in data:
        ts = data["timestamp"]
        if not isinstance(ts, str) or not ts.strip():
            return None, "Trường 'timestamp' phải là chuỗi ISO 8601 không rỗng."

    payload = data.get("payload")
    if not isinstance(payload, dict):
        return None, "Thiếu hoặc sai định dạng trường bắt buộc 'payload' (JSON object)."

    student_id = payload.get("student_id")
    if not isinstance(student_id, str) or not student_id.strip():
        return None, "Thiếu trường bắt buộc 'payload.student_id'."

    return data, None


def _parse_attempt_header(raw_attempt: str | None) -> int:
    if not raw_attempt:
        return 1
    try:
        parsed = int(raw_attempt)
        return parsed if parsed >= 1 else 1
    except ValueError:
        return 1


def create_service_app(
    *,
    service_name: str,
    title: str,
    description: str,
    port: int,
    default_db_path: Path,
    event_handler: Callable[[dict[str, Any]], DomainOutcome],
) -> FastAPI:
    """Factory tạo ứng dụng FastAPI độc lập cho từng dịch vụ đích (Finance/LMS/Notification)."""
    logger = logging.getLogger(f"service.{service_name}")

    @asynccontextmanager
    async def lifespan(app_instance: FastAPI):
        database.init_db(app_instance.state.db_path)
        yield

    app = FastAPI(
        title=title,
        description=description,
        version="1.0.0",
        lifespan=lifespan,
    )

    app.state.service_name = service_name
    app.state.port = port
    app.state.db_path = Path(default_db_path)
    app.state.fault_injector = FaultInjector(default_fail_times=2)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    base_prefix = f"/api/{service_name}"

    @app.get(f"{base_prefix}/health")
    async def health() -> dict[str, Any]:
        return {
            "service": service_name,
            "status": "OK",
            "port": app.state.port,
            "timestamp": database.now_iso(),
            "fault_mode": app.state.fault_injector.status(),
            "total_records": database.count_records(app.state.db_path),
        }

    @app.post(f"{base_prefix}/events")
    async def receive_event(request: Request) -> JSONResponse:
        raw_body = await request.body()
        event, validation_error = _validate_event_envelope(raw_body)
        if validation_error is not None or event is None:
            return JSONResponse(
                status_code=400,
                content={
                    "error": "INVALID_EVENT_FORMAT",
                    "message": validation_error or "Dữ liệu sự kiện không hợp lệ.",
                    "service": service_name,
                },
            )

        event_id = event["event_id"].strip()
        event_type = event["event_type"]
        payload = event["payload"]
        attempt = _parse_attempt_header(request.headers.get("X-Attempt"))
        is_replay = (request.headers.get("X-Replay") or "").strip().lower() == "true"

        fault = app.state.fault_injector.evaluate(event_id)
        if fault is not None:
            logger.warning(
                "FAULT_INJECTED | service=%s event=%s attempt=%d mode=%s HTTP=%d",
                service_name,
                event_id,
                attempt,
                fault["mode"],
                fault["status_code"],
            )
            return JSONResponse(
                status_code=fault["status_code"],
                content={
                    "error": fault["error"],
                    "message": fault["message"],
                    "service": service_name,
                    "event_id": event_id,
                    "mode": fault["mode"],
                },
            )

        try:
            outcome = event_handler(event)
        except DomainValidationError as exc:
            logger.warning(
                "DOMAIN_VALIDATION_ERROR | service=%s event=%s err=%s",
                service_name,
                event_id,
                exc,
            )
            return JSONResponse(
                status_code=400,
                content={
                    "error": "INVALID_BUSINESS_DATA",
                    "message": str(exc),
                    "service": service_name,
                    "event_id": event_id,
                },
            )

        record, is_duplicate = database.record_event_idempotent(
            app.state.db_path,
            event_id=event_id,
            event_type=event_type,
            student_id=payload.get("student_id"),
            course_code=payload.get("course_code"),
            action=outcome.action,
            domain_status=outcome.domain_status,
            summary=outcome.message,
            attempt=attempt,
            is_replay=is_replay,
            payload=event,
            domain_data=outcome.domain_data,
        )

        response_message = (
            f"Sự kiện {event_id} đã được xử lý trước đó (idempotent, bỏ qua trùng lặp)."
            if is_duplicate
            else outcome.message
        )
        logger.info(
            "PROCESSED | service=%s event=%s type=%s attempt=%d replay=%s idempotent=%s",
            service_name,
            event_id,
            event_type,
            attempt,
            is_replay,
            is_duplicate,
        )
        return JSONResponse(
            status_code=200,
            content={
                "service": service_name,
                "event_id": event_id,
                "status": "PROCESSED",
                "message": response_message,
                "action": record["action"],
                "domain_status": record["domain_status"],
                "idempotent": is_duplicate,
                "attempt": attempt,
                "is_replay": is_replay,
                "received_at": record["received_at"],
            },
        )

    @app.get(f"{base_prefix}/records")
    async def list_records(
        event_id: str | None = Query(default=None, description="Lọc theo mã sự kiện"),
        limit: int = Query(default=100, ge=1, le=500),
    ) -> dict[str, Any]:
        records = database.query_records(app.state.db_path, event_id=event_id, limit=limit)
        return {
            "service": service_name,
            "status": "OK",
            "port": app.state.port,
            "fault_mode": app.state.fault_injector.status(),
            "total": len(records),
            "records": records,
        }

    @app.delete(f"{base_prefix}/records")
    async def reset_records() -> dict[str, Any]:
        deleted = database.clear_records(app.state.db_path)
        fault_state = app.state.fault_injector.configure("NORMAL")
        return {
            "service": service_name,
            "deleted": deleted,
            "fault_mode": fault_state,
            "message": f"Đã xóa {deleted} bản ghi và đặt lại {service_name} về NORMAL.",
        }

    @app.get(f"{base_prefix}/fault-mode")
    async def get_fault_mode() -> dict[str, Any]:
        return {
            "service": service_name,
            **app.state.fault_injector.status(),
        }

    @app.post(f"{base_prefix}/fault-mode")
    async def set_fault_mode(body: FaultModeRequest) -> JSONResponse:
        try:
            state = app.state.fault_injector.configure(
                mode=body.mode,
                fail_times=body.fail_times,
            )
        except ValueError as exc:
            return JSONResponse(
                status_code=400,
                content={
                    "error": "INVALID_FAULT_MODE",
                    "message": str(exc),
                    "service": service_name,
                },
            )
        logger.info(
            "FAULT_MODE_UPDATED | service=%s mode=%s fail_times=%s",
            service_name,
            state["mode"],
            state["fail_times"],
        )
        return JSONResponse(
            status_code=200,
            content={
                "service": service_name,
                "mode": state["mode"],
                "fail_times": state["fail_times"],
                "reset_counters": True,
                "message": f"Đã chuyển chế độ lỗi của {service_name} sang {state['mode']}.",
            },
        )

    return app

