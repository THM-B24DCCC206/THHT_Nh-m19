# DESIGN SPECIFICATION — University Integration Hub

> **Task:** `TV3-DESIGN-001`  
> **Product Name:** University Integration Hub  
> **Domain:** Content-based Message Routing, Bounded Retry & Dead-Letter Queue (DLQ) Observability Console (Topic 12)  
> **Target Stack:** React + TypeScript + Ant Design v5 (`antd`)  

---

## 1. Product Identity & Design Philosophy

**University Integration Hub** is an **Enterprise Integration & Observability Control Plane**, not a student administration portal or marketing website. Its primary users are:
1. **Integration Engineers / Operators** monitoring message delivery, diagnosing `RETRYING` vs `NON_RETRYABLE` failures, editing malformed payloads, and re-driving DLQ entries safely.
2. **Evaluators / Demo Presenters** verifying the 6 mandatory integration scenarios (`EVT-0001`..`EVT-0006`), fault injection (`NORMAL`, `TRANSIENT_FAIL`, `PERSISTENT_FAIL`), and DLQ replay idempotency.

### Core UX Principles
1. **Truthful Observability (Zero Fake Data):** Every KPI, connection badge, log row, and test verdict MUST come from live API responses (`:8000`, `:8001`, `:8002`, `:8003`). If a service is unreachable or CORS-blocked, display `OFFLINE` / `UNKNOWN` explicitly.
2. **Error-Class Clarity:** Visually and structurally separate **Transient Errors** (Amber, retryable up to `MAX_RETRIES=3` with `1s -> 2s` backoff) from **Permanent / Non-retryable Errors** (`INVALID_FORMAT` / `R5` / HTTP `4xx` -> Red, 0 retry -> direct DLQ).
3. **Safe Replay Guardrails:** Because `POST /api/dlq/{dlq_id}/replay` in `middleware/engine.py` does not block re-replaying a `REPLAYED_SUCCESS` record at the backend, the UI MUST enforce confirmation dialogs, in-flight locking, and disabled state for already-replayed items.
4. **High-Density Scannability:** Monospace tabular identifiers (`event_id`, `dlq_id`, `rule_id`, `http_status`, `latency_ms`, `timestamp`) paired with Ant Design `Table` (`size="small"`), `Drawer`, and `Tag` components.

---

## 2. Information Architecture & Navigation

The 7 screens are organized into 3 operational groups in the persistent left sidebar:

| Group | Screen | Route | Primary Purpose |
| :--- | :--- | :--- | :--- |
| **OBSERVE** | 1. Overview | `/` (or `/overview`) | Live Middleware KPIs, topology health, retry/backoff policy, DLQ alert block, recent logs |
| | 4. Audit Log Explorer | `/logs` | Searchable, filterable delivery & attempt-level audit trail with detail drawer |
| **OPERATE** | 2. Event Producer | `/producer` | Construct/edit 3 event types (or malformed JSON), send to `POST /api/events`, inspect routing & results |
| | 3. Service Control | `/services` | Fault-mode control (`NORMAL`, `TRANSIENT_FAIL`, `PERSISTENT_FAIL`) & received records for `:8001/:8002/:8003` |
| | 5. DLQ Management | `/dlq` | Inspect failed messages, edit `raw_message` JSON, safely replay `PENDING`/`REPLAY_FAILED` items |
| **VERIFY** | 6. Routing Rules | `/rules` | Live `R1`–`R4` table from `GET /api/routing-rules` + `R5` validation error branch + visual routing diagram |
| | 7. Test Scenario Lab | `/lab` | Execute the 6 mandatory scenarios (`EVT-0001`..`EVT-0006`), capture live evidence, retry timeline & replay |

---

## 3. Global Application Shell & Wireframe

```text
+---------------------------------------------------------------------------------------------------+
| [Hub Logo] University Integration Hub   | MW :8000 [● ONLINE] | Pending DLQ: 2 | [↻ Refresh] [Auto] |
+--------------------+------------------------------------------------------------------------------+
| OBSERVE            |  Page Title (e.g. Overview)                                [Primary Action]  |
|  [■] Overview      |  Subtitle / Endpoint Context                                                 |
|  [≡] Audit Logs    +------------------------------------------------------------------------------+
|                    |                                                                              |
| OPERATE            |  [ Alert Banner if Middleware Offline or Pending DLQ > 0 ]                   |
|  [▶] Event Producer|                                                                              |
|  [⚙] Service Ctrl  |                                                                              |
|  [⚠] DLQ Mgmt (2)  |   Main Workspace Grid (24-col AntD Row/Col, gutter: 16px)                    |
|                    |                                                                              |
| VERIFY             |                                                                              |
|  [⑂] Routing Rules |                                                                              |
|  [✓] Scenario Lab  |                                                                              |
|                    |                                                                              |
|--------------------|                                                                              |
| MW: localhost:8000 |                                                                              |
| Timeout: 2.0s      |                                                                              |
+--------------------+------------------------------------------------------------------------------+
```

### 3.1 Top Header (`64px` height, `Layout.Header`)
- **Left:** Product title (`University Integration Hub`) + active environment pill (`localhost:8000`).
- **Right:**
  - **Middleware Health Pill:** Derived from `GET /api/health` (`ONLINE` in Green when 200 OK; `OFFLINE` in Red when network error/timeout). Shows last checked timestamp.
  - **Pending DLQ Quick-Link Badge:** Derived from `summary.pending_dlq`. Clicking navigates to `/dlq?status=PENDING`.
  - **Manual Refresh Button** + **Auto-Poll Toggle** (`Off` / `5s` / `10s`, default `Off` or `10s` paused during active form editing).

### 3.2 Persistent Left Sidebar (`240px` expanded, `64px` collapsed, `Layout.Sider`)
- Collapsible via trigger on laptop/compact viewports.
- Displays live badge count on **DLQ Management** (`summary.pending_dlq`) when `> 0`.
- Footer pins Middleware base URL and active retry policy (`MAX_RETRIES=3 | 1s, 2s | 2.0s timeout`) sourced from `GET /api/health`.

---

## 4. Responsive Breakpoints

| Viewport Tier | Width | Sidebar Behavior | Grid & Table Behavior |
| :--- | :--- | :--- | :--- |
| **Desktop** | `>= 1440px` | Fixed `240px` expanded | 4-col KPI row (`span=6`), split 2-pane editors (`12/12`), full table columns visible |
| **Laptop** | `1280px – 1439px` | `220px` expanded (collapsible) | 4-col KPI row (`span=6`), split 2-pane editors (`12/12`), horizontal scroll on dense tables if needed |
| **Compact** | `< 1280px` | Auto-collapsed to `64px` icon rail (or drawer `< 992px`) | 2x2 KPI grid (`span=12`), stacked form + inspector (`span=24`), horizontal table scroll |

---

## 5. Shared Component Patterns (Ant Design v5)

| Pattern | Ant Design Components | Behavior & Rules |
| :--- | :--- | :--- |
| **Status Badge** | `Tag` + `@ant-design/icons` | Always renders `[Icon] [UPPERCASE_CODE]` using `DESIGN_TOKENS.md` §4.2. Never color-only. |
| **Monospace Field** | `Typography.Text code copyable` | Used for `event_id`, `dlq_id`, `rule_id`, URLs, `receipt_no`. |
| **JSON Inspector / Editor** | Monospace `<textarea>` or CodeMirror/Monaco | Syntax-colored dark `#090D14` container, line numbers, "Format JSON" button, inline `JSON.parse` error banner with line/position. |
| **Detail Drawer** | `Drawer` (`width={560}`) | Non-blocking right slide-over for Audit Log detail (Screen 4) and DLQ payload inspection (Screen 5). |
| **Safe Action Modal** | `Modal` (`confirmLoading`) | Mandatory before DLQ Replay; displays `dlq_id`, `event_id`, target destination(s), and whether `raw_message` was modified. |
| **KPI Card** | `Card` + `Statistic` | Displays label, tabular monospace number, and source note (`GET /api/health`). Shows `—` (never `0`) when Middleware is offline. |

---

## 6. Cross-Cutting System States

Every screen MUST explicitly handle these 5 states:

1. **Loading:** Use `Skeleton` for initial card/table loads and `Spin` / button `loading` prop for mutations (`POST /api/events`, `POST /api/dlq/{id}/replay`, `POST /fault-mode`).
2. **Empty:** Use Ant Design `Empty` with domain-specific copy and a direct next action (e.g., *"No DLQ messages found. All routed events succeeded or no events have been sent yet."* + link to Event Producer).
3. **Error (API / Validation):** Use `Alert` (`type="error"`, `showIcon`) displaying the exact HTTP status and `error` / `message` from the backend without swallowing details.
4. **Offline (Unreachable Service):** When `GET /api/health` or target service (`:8001/:8002/:8003`) fails due to connection refused / timeout / CORS:
   - Display a persistent top `Alert` (`type="error"`): *"Middleware (:8000) is unreachable. Verify uvicorn is running on port 8000."*
   - Disable mutation buttons that depend on the offline service (`Send Event`, `Replay`, `Apply Fault Mode`).
   - Never display stale cached numbers as live without a visible `"Last synced at ... (Offline)"` warning.
5. **Disabled:** Clearly explain *why* a control is disabled via `Tooltip` (e.g., *"Already replayed successfully (`REPLAYED_SUCCESS`). Re-replay is disabled to prevent duplicate processing."*).

---

## 7. Observed API Constraints & Architectural Gaps

Based on direct inspection of `middleware/app.py`, `middleware/engine.py`, `middleware/database.py`, `middleware/router.py`, and `README.md`:

1. **Target Service Health & Fault-Mode Readback (`:8001`, `:8002`, `:8003`):**
   - `GET /api/health` on `:8000` only returns Middleware config (`destinations` URLs) and SQLite summary counts; it does **not** probe `:8001/:8002/:8003`.
   - `README.md` §3.5 defines `POST /api/<service>/events`, `GET /api/<service>/records`, and `POST /api/<service>/fault-mode`, but does **not** specify `GET /api/<service>/fault-mode` or `GET /api/<service>/health`, nor guarantee CORS headers on `:8001–:8003`.
   - **Design Mitigation:** Probe connectivity via `GET /api/<service>/records` (if CORS allows); show `UNKNOWN / OFFLINE` when unreachable; track last-applied Fault Mode in UI session state with an explicit *"Session-tracked (no GET fault-mode endpoint)"* badge.
2. **Audit Log & DLQ Filtering (`GET /api/logs`, `GET /api/dlq`):**
   - Backend supports exact-match query params (`event_id`, `destination`, `status`, `limit <= 500`) and no `offset` or date-range filter.
   - **Design Mitigation:** Fetch with `limit=100` (or `500` when searching) and provide client-side filtering for `rule_id`, `is_replay`, `reason_type`, and text search, while clearly labeling server-side vs client-side filters.
3. **DLQ Replay Idempotency (`POST /api/dlq/{dlq_id}/replay`):**
   - Backend allows replaying an entry even if `status === "REPLAYED_SUCCESS"`.
   - **Design Mitigation:** Frontend MUST disable the Replay action for `REPLAYED_SUCCESS` entries and lock the button while a replay request is in-flight.
4. **Rule `R5` Location:**
   - `GET /api/routing-rules` returns only `R1`–`R4` from `routing_rules.json`. `R5` is enforced in `middleware/engine.py` on validation failure.
   - **Design Mitigation:** Screen 6 renders `R1`–`R4` dynamically from `GET /api/routing-rules` and renders `R5` as a dedicated static/system validation-error branch card clearly labeled *"Enforced by Schema Validator (`engine.py`)"*.
