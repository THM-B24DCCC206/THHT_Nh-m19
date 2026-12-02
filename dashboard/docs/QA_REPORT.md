# QA REPORT — University Integration Hub (`TV3-QA-001`)

> **Date:** 2026-12-02  
> **Reviewer:** Senior QA Automation Engineer, UI/UX Reviewer & System Integration Tester  
> **Runtime URLs Tested:**
> - Frontend (Vite): `http://localhost:5173`
> - Middleware (FastAPI): `http://localhost:8000`
> - Target Services (`8001`, `8002`, `8003`): Not present in `services/` in repository; `:8001/api/finance/records` returned `HTTP 404` / `ReadTimeout`, `:8002` & `:8003` refused connection (`ERR_CONNECTION_REFUSED`).

---

## 1. Executive Summary

- **Browser & Visual QA:** Executed real headless Chrome (CDP) across all **7 screens + 404 route** at **4 viewports** (`1920x1080`, `1440x900`, `1366x768`, `390x844`). Zero horizontal page overflow (`scrollWidth <= innerWidth`) on every route/viewport. Zero uncaught JS exceptions (`exceptions: []`).
- **UI Fixes Applied (CSS-only per Fix Policy):**
  - Fixed mobile (`390x844`) Sider hamburger trigger overlapping Breadcrumb (`Trang chủ / ...`).
  - Fixed mobile header clipping `ONLINE` status pill when `Pending DLQ` wrapped.
  - Fixed `.page-heading` flex-wrap so `Raw / malformed mode` switch label on Event Producer no longer wraps 1-word-per-line on `390px`.
  - Added `@media (prefers-reduced-motion: reduce)` support.
- **Integration QA:**
  - **Middleware-only flows (Overview, Event Producer R5/INVALID_FORMAT, Audit Log Explorer, DLQ Inspector/Editor, Routing Rules, Test Lab TC04):** **PASS** with live SQLite/FastAPI responses.
  - **Target-service dependent scenarios (TC01, TC02, TC03, TC05, TC06 & Service Control fault injection):** **BLOCKED** because `services/` (`Finance :8001`, `LMS :8002`, `Notification :8003`) are not available in this environment. Frontend handles unavailability honestly (`OFFLINE` / `UNVERIFIED` / `BLOCKED`, never fake `PASS` or `ONLINE`).

---

## 2. Visual & Responsive Quality Assessment

| Viewport | Routes Checked | Horizontal Overflow | Findings |
| :--- | :---: | :---: | :--- |
| `1920x1080` (Desktop XL) | 8/8 | `false` | Clean 4-col KPI grid, crisp dark enterprise contrast, monospace tabular IDs, readable tables. |
| `1440x900` (Desktop) | 8/8 | `false` | Balanced 2-col Event Producer & Test Lab split, drawers (`560px` / `640px`) fit cleanly. |
| `1366x768` (Laptop) | 8/8 | `false` | Dense tables scroll cleanly inside `Table` container without page-level overflow. |
| `390x844` (Mobile) | 8/8 | `false` | Fixed 3 mobile layout bugs in `dashboard/src/styles/index.css` (header clip, breadcrumb overlap, page-heading wrap). Verified via re-capture. |

---

## 3. Browser & Console Quality

- **Uncaught JS Exceptions:** `0`
- **Ant Design v6 Deprecation Warnings (Console):** Observed non-blocking AntD v6 warnings (`Space direction` -> `orientation`, `Alert message` -> `title`, `Drawer width` -> `size`, `List` deprecation). Logged as `BUG-QA-004` for Codex cleanup.
- **Network / CORS:**
  - All `http://localhost:8000/api/*` requests succeeded with proper CORS headers.
  - `GET http://localhost:5173/favicon.ico` returned `404` (`BUG-QA-005`).
  - `http://localhost:8002/api/lms/records` & `http://localhost:8003/api/notification/records` returned `net::ERR_CONNECTION_REFUSED` (expected, services offline).
  - `POST http://localhost:8000/api/events` returned `400` for `EVT-BAD` / `TC04` (expected `INVALID_FORMAT` -> `SENT_TO_DLQ` behavior).

---

## 4. Integration Summary

- **Verified Live:**
  - `GET /api/health`: Returned `200 OK` with `max_retries=3`, `retry_backoff_seconds=[1.0, 2.0]`, `request_timeout_seconds=2.0`, and real SQLite counters.
  - `POST /api/events` (Event Producer Raw Mode & Test Lab TC04): Returned `400`, `rule_matched: "R5"`, `overall_status: "SENT_TO_DLQ"`, `error: "INVALID_FORMAT"`, `dlq_id` persisted.
  - `GET /api/logs` & Detail Drawer: Rendered `attempt=0`, `INVALID_FORMAT`, `HTTP 400`, full `error_message`.
  - `GET /api/dlq` & Inspector Drawer: Rendered `PENDING` entries, `raw_message` in JSON editor, `Format JSON` button.
  - `GET /api/routing-rules`: Rendered `R1`–`R4` + `R5` system validation card.
  - `Test Lab TC01`: Probed Finance `:8001` (`HTTP 404: Cannot GET /api/finance/records`) and transitioned honestly to `BLOCKED`.
- **Blocked (No False PASS):** `TC01`, `TC02`, `TC03`, `TC05`, `TC06`, and `Service Control` fault injection (`POST /api/<service>/fault-mode`) remain `BLOCKED` until TV1's `services/` are running.

---

## 5. Evidence Index

- UI QA Screenshots: `dashboard/evidence/ui-qa/` (`desktop-1920-*.png`, `laptop-1366-*.png`, `mobile-390-*.png`, `producer-raw-r5-response.png`, `logs-detail-drawer.png`, `dlq-replay-confirm-modal.png`)
- Integration Screenshots: `dashboard/evidence/integration/` (`testlab-tc04-pass.png`, `testlab-tc01-blocked.png`)

---

## 6. TV3-FIX-001 Regression — 2026-12-02

This section supersedes the open-code status in Section 3 while preserving the original QA history.

- Added Vitest + React Testing Library regression suite: **3 files, 9 tests**.
- Covered Producer required-field blocking, valid payload, intentional malformed raw JSON, unique normal event IDs, and `PARTIAL_DLQ` presentation.
- Covered Replay success, error response without `dlq_id/status`, and in-flight double-submit prevention.
- Covered URL query hydration into Logs form and API request.
- Ant Design v6 deprecated patterns listed in `BUG-QA-004` are no longer present in `dashboard/src`.
- Existing visual screenshots remain valid historical evidence; a new full visual capture was not created by this task.
- Real integration scenarios requiring TV1 remain BLOCKED and were not replaced with mocks.
- Final quality gate: `typecheck` PASS, ESLint PASS, production build PASS, and **9/9** Frontend tests PASS.
- Middleware regression: **11/11** unit tests PASS (one dependency deprecation warning from Starlette/AnyIO).
- Real API recheck: health/logs/DLQ/routing-rules returned HTTP 200; malformed TC04 returned HTTP 400 with `R5`, `SENT_TO_DLQ`, and `INVALID_FORMAT`.
- Production build retains the non-blocking Vite warning for one minified chunk over 500 kB.
