import json
import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import config
import database
import engine
import router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    database.init_db()
    yield


app = FastAPI(
    title="Integration Middleware — Routing, Retry & DLQ (Chủ đề 12)",
    description=(
        "Middleware định tuyến thông điệp theo nội dung (Content-based Routing), "
        "tự động Retry tối đa 3 lần với lỗi tạm thời và chuyển thông điệp lỗi sang Dead-Letter Queue (DLQ)."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    """Kiểm tra trạng thái Middleware và thống kê nhanh Audit Log / DLQ."""
    return {
        "service": "integration-middleware",
        "status": "OK",
        "timestamp": database.now_iso(),
        "config": {
            "max_retries": config.MAX_RETRIES,
            "retry_backoff_seconds": config.RETRY_BACKOFF_SECONDS,
            "request_timeout_seconds": config.REQUEST_TIMEOUT,
            "destinations": config.DESTINATION_ENDPOINTS,
        },
        "summary": database.get_summary_counts(),
    }


@app.post("/api/events")
async def ingest_event(request: Request) -> JSONResponse:
    """
    API 1 — Tiếp nhận sự kiện JSON:
    Đọc raw body để bắt được cả JSON hỏng/sai định dạng rồi chuyển thẳng vào DLQ (0 retry).
    """
    raw_body = await request.body()
    status_code, payload = await engine.process_incoming_event(raw_body)
    return JSONResponse(status_code=status_code, content=payload)


@app.get("/api/logs")
async def list_audit_logs(
    event_id: str | None = Query(default=None, description="Lọc theo mã sự kiện"),
    destination: str | None = Query(default=None, description="Lọc theo đích nhận (finance/lms/notification/dlq)"),
    status: str | None = Query(default=None, description="Lọc theo trạng thái xử lý"),
    limit: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    """API 2 — Xem nhật ký định tuyến và quá trình retry."""
    logs = database.query_audit_logs(
        event_id=event_id,
        destination=destination,
        status=status,
        limit=limit,
    )
    return {
        "total": len(logs),
        "logs": logs,
    }


@app.get("/api/dlq")
async def list_dlq_messages(
    status: str | None = Query(default=None, description="Lọc theo trạng thái (PENDING/REPLAYED_SUCCESS/REPLAY_FAILED)"),
    event_id: str | None = Query(default=None, description="Lọc theo mã sự kiện"),
    destination: str | None = Query(default=None, description="Lọc theo đích lỗi"),
    limit: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    """API 3 — Xem danh sách thông điệp lỗi trong Dead-Letter Queue (DLQ)."""
    messages = database.query_dlq_messages(
        status=status,
        event_id=event_id,
        destination=destination,
        limit=limit,
    )
    return {
        "total": len(messages),
        "messages": messages,
    }


@app.post("/api/dlq/{dlq_id}/replay")
async def replay_dlq_message(dlq_id: int, request: Request) -> JSONResponse:
    """
    API 4 — Xử lý lại (Re-drive) một bản ghi từ DLQ.
    Body tùy chọn: có thể để trống (dùng lại raw_message gốc) hoặc gửi kèm JSON sự kiện đã chỉnh sửa.
    """
    raw_body = await request.body()
    override_event: dict[str, Any] | None = None
    if raw_body.strip():
        try:
            parsed = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return JSONResponse(
                status_code=400,
                content={
                    "error": "INVALID_JSON_BODY",
                    "message": f"Body gửi lên để replay không phải JSON hợp lệ: {exc}",
                },
            )
        if not isinstance(parsed, dict):
            return JSONResponse(
                status_code=400,
                content={
                    "error": "INVALID_JSON_BODY",
                    "message": "Body replay phải là một JSON object.",
                },
            )
        override_event = parsed

    status_code, payload = await engine.replay_dlq_entry(dlq_id, override_event=override_event)
    return JSONResponse(status_code=status_code, content=payload)


@app.get("/api/routing-rules")
async def get_routing_rules() -> dict[str, Any]:
    """API 5 — Trả về bảng luật định tuyến hiện hành từ routing_rules.json."""
    return router.load_routing_rules()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app:app",
        host=config.MIDDLEWARE_HOST,
        port=config.MIDDLEWARE_PORT,
        reload=True,
    )
