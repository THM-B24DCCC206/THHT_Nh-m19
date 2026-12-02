# TV1 HANDOFF CHECKLIST — Destination Services (`Finance`, `LMS`, `Notification`)

> **Task:** `TV3-POSTMAN-001`  
> **Audience:** Thành viên 1 (TV1) — Backend Destination Services  
> **Purpose:** Exact contract & runtime requirements required by Middleware (`:8000`), Dashboard (`:5173`), and Postman Integration Suite (`TV3-POSTMAN-001`).

---

## 1. Required Services & Ports

| Service | Required Port | Base URL | Conflict Note |
| :--- | :---: | :--- | :--- |
| **Finance Service** | `8001` | `http://localhost:8001` | Ensure any unrelated process occupying port `8001` is stopped before starting Finance. |
| **LMS Service** | `8002` | `http://localhost:8002` | Must bind `0.0.0.0:8002` or `127.0.0.1:8002`. |
| **Notification Service** | `8003` | `http://localhost:8003` | Must bind `0.0.0.0:8003` or `127.0.0.1:8003`. |

---

## 2. Required Endpoints per Service (`{service}` = `finance` | `lms` | `notification`)

### 2.1 `POST /api/{service}/events`
- Called by Middleware (`middleware/engine.py`) with `Content-Type: application/json`, headers `X-Attempt: 1|2|3`, `X-Event-Id`, `X-Replay: true|false`, and JSON event body (`event_id`, `event_type`, `timestamp`, `payload`).
- **Behavior by Fault Mode:**
  - `NORMAL`: Return `200 OK` JSON:
    ```json
    { "service": "finance", "event_id": "EVT-0001", "status": "PROCESSED", "message": "OK" }
    ```
  - `TRANSIENT_FAIL`: Return `503 Service Unavailable` for the first `fail_times` attempts **per `event_id`** (default `2`), then `200 OK` on attempt `fail_times + 1`:
    ```json
    { "error": "TEMPORARY_UNAVAILABLE", "message": "Dịch vụ tạm quá tải, vui lòng thử lại." }
    ```
  - `PERSISTENT_FAIL`: Always return `503 Service Unavailable` on every call.
- **Idempotency:** Should handle duplicate `event_id` safely (or record cleanly) when replayed via `X-Replay: true`.
- **Latency:** Must respond well within Middleware's `REQUEST_TIMEOUT = 2.0s`.

### 2.2 `GET /api/{service}/records`
- Used by Dashboard (`ServicesPage`, `TestLabPage`) and Postman (`Folder 00`) as the connectivity probe and received-events history.
- Must return `200 OK` with JSON (e.g., `{ "service": "finance", "total": 0, "records": [] }` or array) containing received events.

### 2.3 `POST /api/{service}/fault-mode`
- Request body:
  ```json
  { "mode": "NORMAL" | "TRANSIENT_FAIL" | "PERSISTENT_FAIL", "fail_times": 2 }
  ```
  (`fail_times` optional, defaults to `2` when `mode == "TRANSIENT_FAIL"`).
- Must return `200 OK` JSON confirming the applied mode (e.g., `{ "service": "finance", "mode": "TRANSIENT_FAIL", "fail_times": 2 }`).
- **Important:** Switching back to `NORMAL` should reset failure counters so subsequent test runs / DLQ Replays succeed immediately.

---

## 3. CORS & Browser Integration Requirement

- **Mandatory:** Enable `CORSMiddleware(allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])` on all 3 FastAPI services (`:8001`, `:8002`, `:8003`), matching `middleware/app.py`.
- Without CORS headers, Dashboard (`http://localhost:5173`) **cannot** call `/api/{service}/records` or `/api/{service}/fault-mode` directly from the browser on `Service Control` and `Test Scenario Lab`.

---

## 4. Handoff Verification Steps

- [ ] `services/` directory committed with clear startup instructions (`uvicorn` commands or launcher script for `:8001`, `:8002`, `:8003`).
- [ ] All 3 `/api/{service}/records` endpoints return `200 OK` with CORS headers.
- [ ] Postman `Folder 00 — Preflight` passes `5/5` requests.
- [ ] Postman `Folder 01`–`05` pass end-to-end (`TC01`–`TC07` + Replay).
