# SCREEN REQUIREMENTS — University Integration Hub

> **Task:** `TV3-DESIGN-001`  
> **Scope:** Detailed UI/UX, layout, Ant Design components, API data mapping, interactions, and edge cases for all 7 required screens.

---

## Screen 1 — Overview (`/overview`)

### 1.1 Purpose
Provide a live operational snapshot of the Integration Middleware (`:8000`), its 4 SQLite summary KPIs, end-to-end architecture topology (`Producer -> Middleware -> Finance/LMS/Notification`), retry/timeout/backoff configuration, pending DLQ alert block, and recent audit activity.

### 1.2 Wireframe & Layout
```text
+------------------------------------------------------------------------------+
| KPI 1: Total Logs    | KPI 2: Total DLQ     | KPI 3: Pending DLQ | KPI 4: Replayed |
| (summary.total_logs) | (summary.total_dlq)  | (summary.pending_dlq)| (replayed_dlq) |
+------------------------------------------------------------------------------+
| Integration Topology & Live Connection Status (span=16) | Retry & Timeout    |
|  [Producer] -> [Middleware :8000 ONLINE]                | Policy (span=8)    |
|                    |-- [Finance :8001]                  | - Max Retries: 3   |
|                    |-- [LMS :8002]                      | - Backoff: 1s, 2s  |
|                    |-- [Notification :8003]             | - Timeout: 2.0s    |
|                    '-- [DLQ Store]                      |                    |
+---------------------------------------------------------+--------------------+
| DLQ Attention Block (span=24, highlighted when pending_dlq > 0)              |
|  Pending: N | Latest failed event_id, destination, reason_type -> [Open DLQ] |
+------------------------------------------------------------------------------+
| Recent Activity Feed (GET /api/logs?limit=10)                                |
|  event_id | event_type | destination | attempt | status | latency | time     |
+------------------------------------------------------------------------------+
```

### 1.3 Ant Design Components
- `Row` / `Col` (`gutter={[16, 16]}`), `Card`, `Statistic` (4 KPI cards, `span={6}` on desktop, `span={12}` `<1280px`).
- `Descriptions` (`size="small"`, `column={1}`) for Retry/Timeout/Backoff policy.
- `Alert` / `Card` for DLQ summary block with `Button type="primary" danger` ("Inspect Pending DLQ") when `pending_dlq > 0`.
- `Table` (`size="small"`, `pagination={false}`) for Recent Activity (last 10 rows).
- Custom SVG/Flex Topology Diagram showing nodes with live status dots (`ONLINE` Green / `OFFLINE` Red / `UNKNOWN` Neutral).

### 1.4 Data Sources & API Mapping
- **4 KPIs:** `GET /api/health` → `summary.total_logs`, `summary.total_dlq`, `summary.pending_dlq`, `summary.replayed_dlq`.
- **Retry/Timeout/Backoff:** `GET /api/health` → `config.max_retries` (`3`), `config.retry_backoff_seconds` (`[1.0, 2.0]`), `config.request_timeout_seconds` (`2.0`), `config.destinations`.
- **Connection Status:**
  - Middleware: `GET /api/health` (`status === "OK"` -> `ONLINE`; network/timeout -> `OFFLINE`).
  - Target services (`:8001`, `:8002`, `:8003`): Optional lightweight probe to `GET /api/<service>/records` (if CORS enabled) + latest delivery outcome from `GET /api/logs?limit=20`. Must show `UNKNOWN / OFFLINE` if unreachable, never fabricated `ONLINE`.
- **Recent Activity:** `GET /api/logs?limit=10` → `logs[]`.
- **DLQ Block:** `GET /api/dlq?status=PENDING&limit=5` → `messages[]`.

### 1.5 Interactions & Edge Cases
- Clicking any `event_id` in Recent Activity navigates to `/logs?event_id=...`.
- Clicking a target node in the topology opens `/services`.
- **Middleware Offline:** KPIs render `—` (never `0`), top `Alert` shows connection error, Recent Activity shows `Empty`/error state with Retry button.
- **Empty DB:** KPIs show `0` (only when `GET /api/health` succeeds with `0`), Recent Activity shows `Empty` with CTA to `/producer`.

---

## Screen 2 — Event Producer (`/producer`)

### 2.1 Purpose
Allow engineers and presenters to construct valid or intentionally malformed JSON events, preview the exact HTTP request, send to `POST /api/events`, and inspect `rule_matched`, per-destination `results`, and `overall_status` (`DELIVERED`, `PARTIAL_DLQ`, `SENT_TO_DLQ`).

### 2.2 Wireframe & Layout
```text
+--------------------------------------+---------------------------------------+
| LEFT PANE: Event Builder (span=12)   | RIGHT PANE: Preview & Inspector (12)  |
|  Event Type: [registration.created v]|  [Tab: Request Preview] [JSON Editor] |
|  Quick Preset: [EVT-0001] [Free R2]  |  POST http://localhost:8000/api/events|
|  [EVT-0004 Malformed]                |  { "event_id": "EVT-0001", ... }      |
|  ----------------------------------- |  ------------------------------------ |
|  Dynamic Form Fields:                |  Response Inspector:                  |
|   - event_id (auto-gen / editable)   |   HTTP Status: [200 OK] / [400 Bad]   |
|   - timestamp (ISO 8601 +07:00)      |   overall_status: [DELIVERED]         |
|   - payload.student_id *             |   rule_matched: [R1]                  |
|   - payload.course_code *            |   Destinations Table / Cards:         |
|   - payload.tuition_fee * (or amount)|    - finance: SUCCESS (1 att, 200)    |
|  ----------------------------------- |    - notification: SUCCESS (1 att)    |
|  [Mode: Form <-> Raw JSON Editor]    |   Raw Response JSON (collapsible)     |
|  [Send Event (POST /api/events)]     |                                       |
+--------------------------------------+---------------------------------------+
```

### 2.3 Ant Design Components
- `Segmented` or `Radio.Group` to select one of the 3 valid `event_type`s (`registration.created`, `payment.completed`, `registration.cancelled`) plus a **Raw / Malformed JSON** mode for negative testing (`EVT-0004` / `R5`).
- `Form` (`layout="vertical"`) with dynamic fields per `event_type`:
  - `registration.created`: `student_id`, `student_name`, `course_code`, `course_name`, `credits`, `tuition_fee` (`>= 0`; note `0` triggers `R2`, `> 0` triggers `R1`).
  - `payment.completed`: `student_id`, `course_code`, `amount_paid` (`> 0`), `payment_method`, `receipt_no`.
  - `registration.cancelled`: `student_id`, `course_code`, `reason`.
- `Tabs` (`Form Builder` | `Raw JSON Editor`) — Raw JSON Editor allows editing invalid JSON syntax directly (essential for testing `R5` / `INVALID_FORMAT`).
- `Button type="primary"` ("Send Event") with `loading` state during retry delays (up to ~6s if a destination retries 3 times with `1s+2s` backoff).
- `Result` / `Alert` banner distinguishing `DELIVERED` (Green), `PARTIAL_DLQ` (Amber), `SENT_TO_DLQ` (Red).
- `List` or `Table` for `results[]` showing `destination`, `status`, `attempts`, `http_status`, `error_message`, and `dlq_id` (clickable link to `/dlq`).

### 2.4 Data Sources & API Mapping
- **Request:** `POST /api/events` with raw JSON body (`Content-Type: application/json`).
- **Response (`200 OK`):** `event_id`, `event_type`, `rule_matched` (`R1`–`R4`), `overall_status` (`DELIVERED` | `PARTIAL_DLQ` | `SENT_TO_DLQ`), `results[]`.
- **Response (`400 Bad Request`):** `event_id`, `event_type`, `rule_matched` (`"R5"` or `null`), `overall_status: "SENT_TO_DLQ"`, `error` (`"INVALID_FORMAT"` | `"NO_ROUTING_RULE_MATCHED"`), `message`, `dlq_id`, `results: []`.

### 2.5 Interactions & Edge Cases
- **In-flight Retry UX:** Because `POST /api/events` is synchronous across up to 3 retries (`1s + 2s` backoff + `2s` timeout), show an active status note: *"Sending & awaiting Middleware retry engine (may take up to 9s on transient/persistent failures)..."* and disable duplicate clicks.
- **Invalid JSON in Raw Editor:** Show an inline warning *"Syntax invalid — sending this will trigger Middleware R5 (INVALID_FORMAT -> DLQ)"* rather than blocking the send button, so users can test malformed JSON!
- **Middleware Offline:** Disable Send button and show connection error `Alert`.

---

## Screen 3 — Service Control (`/services`)

### 3.1 Purpose
Provide a fault-injection control panel for the 3 target microservices (`Finance :8001`, `LMS :8002`, `Notification :8003`), allowing operators to switch between `NORMAL`, `TRANSIENT_FAIL` (with `fail_times`), and `PERSISTENT_FAIL`, inspect connection errors, and view received event records if the service API responds.

### 3.2 Wireframe & Layout
```text
+------------------------+------------------------+------------------------+
| FINANCE SERVICE (:8001)| LMS SERVICE (:8002)    | NOTIFICATION (:8003)   |
| Status: [● ONLINE]     | Status: [● ONLINE]     | Status: [○ OFFLINE]    |
| Endpoint: /api/finance | Endpoint: /api/lms     | Endpoint: /api/notif.. |
|                        |                        |                        |
| Fault Mode:            | Fault Mode:            | Fault Mode:            |
|  (•) NORMAL            |  (•) NORMAL            |  ( ) NORMAL            |
|  ( ) TRANSIENT_FAIL    |  ( ) TRANSIENT_FAIL    |  ( ) TRANSIENT_FAIL    |
|  ( ) PERSISTENT_FAIL   |  ( ) PERSISTENT_FAIL   |  ( ) PERSISTENT_FAIL   |
|  fail_times: [ 2 ]     |  fail_times: [ 2 ]     |  fail_times: [ 2 ]     |
| [Apply Fault Mode]     | [Apply Fault Mode]     | [Apply Fault Mode]     |
|                        |                        |                        |
| [View Received Records]| [View Received Records]| [Connection Error Info]|
+------------------------+------------------------+------------------------+
| Received Events History (Selected Service — GET /api/<service>/records)  |
|  event_id | event_type | status | received_at | payload preview          |
+--------------------------------------------------------------------------+
```

### 3.3 Ant Design Components
- 3 equal `Col span={8}` (`span={24}` on `<1280px`) `Card`s for Finance, LMS, Notification.
- `Radio.Group` for `mode` (`NORMAL`, `TRANSIENT_FAIL`, `PERSISTENT_FAIL`).
- `InputNumber` (`min={1}`, `max={10}`, `defaultValue={2}`) for `fail_times` — **enabled only when `mode === "TRANSIENT_FAIL"`**.
- `Button type="primary"` ("Apply Fault Mode") with per-card `loading` state.
- `Alert` inside card when unreachable or CORS-blocked, displaying exact error (`Failed to fetch` / `NetworkError` / `HTTP 5xx`).
- Bottom `Card` with `Tabs` (`Finance` | `LMS` | `Notification`) + `Table` (`size="small"`) rendering `GET /api/<service>/records`.

### 3.4 Data Sources & API Mapping
- **Set Fault Mode:** `POST http://localhost:<port>/api/<service>/fault-mode` with `{ "mode": "...", "fail_times": <int> }`.
- **Received History:** `GET http://localhost:<port>/api/<service>/records`.
- **Ports:** Finance `8001`, LMS `8002`, Notification `8003`.

### 3.5 Interactions & Edge Cases
- **No `GET /fault-mode` Endpoint:** Per `README.md` §3.5, TV1's contract does not define a `GET` endpoint for current fault mode. The UI must display a `"Session State"` tag next to the selected mode (or `"Unverified"` before first apply) and never claim it queried the service's internal state if it didn't.
- **Service Offline / CORS Blocked:** Show `OFFLINE / UNREACHABLE` badge, display the exact network/CORS error message, and disable "Apply Fault Mode" or allow retry probe.
- **Empty Records:** Show `Empty` ("No events processed by this service yet").

---

## Screen 4 — Audit Log Explorer (`/logs`)

### 4.1 Purpose
Provide a complete, attempt-level observability table of every routing, validation, retry, and replay attempt recorded in Middleware SQLite `audit_logs`, with filtering and a slide-over detail drawer.

### 4.2 Wireframe & Layout
```text
+------------------------------------------------------------------------------+
| Filters: [Search event_id] [Destination v] [Status v] [Replay Only] [Reset]  |
+------------------------------------------------------------------------------+
| Table: Audit Logs (GET /api/logs)                                            |
| Event ID | Event Type | Dest | Rule | Att | HTTP | Status | Latency | Time |R|
| EVT-0005 | reg.created| fin  | R1   |  3  | 200  | SUCCESS| 14.2 ms |20:10 | |
| EVT-0005 | reg.created| fin  | R1   |  2  | 503  | RETRY..| 12.1 ms |20:10 | |
| EVT-0005 | reg.created| fin  | R1   |  1  | 503  | RETRY..| 15.0 ms |20:10 | |
| EVT-0006 | reg.created| fin  | R1   |  1  | 200  | SUCCESS| 11.4 ms |20:18 |↻|
+------------------------------------------------------------------------------+
  (Click any row -> Opens 560px Right Drawer with full metadata & error_message)
```

### 4.3 Ant Design Components
- Filter Bar: `Input.Search` (`event_id`), `Select` (`destination`: `finance`, `lms`, `notification`, `dlq`), `Select` (`status`: `SUCCESS`, `RETRYING`, `NON_RETRYABLE`, `MAX_RETRY_EXCEEDED`, `INVALID_FORMAT`), `Switch` (`is_replay`), `Select` (`limit`: `100` | `250` | `500`).
- `Table` (`size="small"`, `rowKey="id"`, clickable rows) with columns:
  1. `Event ID` (`event_id`, monospace, copyable)
  2. `Event Type` (`event_type` or `—` when null)
  3. `Destination` (`destination` tag: `finance`, `lms`, `notification`, `dlq`)
  4. `Attempt` (`attempt` — e.g. `1`, `2`, `3`, or `0` for `R5`)
  5. `HTTP Status` (`http_status` monospace badge, or `—`)
  6. `Processing Status` (`status` semantic badge)
  7. `Latency` (`latency_ms` formatted as `14.2 ms`, right-aligned tabular-nums)
  8. `Timestamp` (`created_at` ISO 8601)
  9. `Replay` (`is_replay` -> Cyan `[↻ REPLAY]` tag when `true`)
- `Drawer` (`width={560}`): Full `Descriptions` of all fields including `id`, `rule_id`, full `error_message`, and quick action button *"Filter all attempts for this event_id"*.

### 4.4 Data Sources & API Mapping
- `GET /api/logs?event_id=...&destination=...&status=...&limit=...` → `{ total, logs[] }`.
- Server-side filters: `event_id` (exact match), `destination`, `status`, `limit` (`1..500`).
- Client-side filters: `is_replay` toggle, partial `event_id` substring search when `event_id` param is omitted.

### 4.5 Interactions & Edge Cases
- Supports URL query params (e.g., `/logs?event_id=EVT-0005`) so clicking an `event_id` from Overview or Test Lab opens pre-filtered logs.
- **Empty / No Match:** `Empty` with "Clear Filters" button.
- **500-row Cap:** If `total === limit`, show subtle info note: *"Showing latest {limit} records (API max 500)."*

---

## Screen 5 — DLQ Management (`/dlq`)

### 5.1 Purpose
Enable operators to inspect messages in the Dead-Letter Queue, classify root causes (`INVALID_FORMAT`, `NON_RETRYABLE_ERROR`, `MAX_RETRY_EXCEEDED`), inspect/edit `raw_message` JSON, and safely trigger Replay with duplicate-replay prevention.

### 5.2 Wireframe & Layout
```text
+------------------------------------------------------------------------------+
| Filters: [Status: PENDING v] [Reason Type v] [Destination v] [Event ID]      |
+------------------------------------------------------------------------------+
| DLQ Table (GET /api/dlq)                                                     |
| DLQ ID | Event ID | Dest | Reason Type | Att | Status | Created | Action     |
| #1     | EVT-0004 | dlq  | INVALID_FMT |  0  | PENDING| 20:08   | [Inspect]  |
| #2     | EVT-0006 | fin  | MAX_RETRY.. |  3  | PENDING| 20:15   | [Replay]   |
+------------------------------------------------------------------------------+
| Slide-over / Split Inspector Drawer (when row selected):                     |
|  dlq_id: #1 | event_id: EVT-0004 | reason_type: INVALID_FORMAT               |
|  error_message: "Thiếu hoặc sai định dạng trường bắt buộc 'timestamp'..."    |
|  [Payload Inspector / JSON Editor]                                           |
|   { "event_id": "EVT-0004", "event_type": "unknown.event", "payload": {} }   |
|  [Format JSON] [Reset to Original]              [Replay Message -> Modal]    |
+------------------------------------------------------------------------------+
```

### 5.3 Ant Design Components
- Filter Bar: `Select` (`status`: `ALL`, `PENDING`, `REPLAYED_SUCCESS`, `REPLAY_FAILED`), `Select` (`reason_type`), `Select` (`destination`), `Input.Search` (`event_id`).
- `Table` (`size="small"`, `rowKey="dlq_id"`):
  - `dlq_id`, `event_id`, `event_type`, `destination`, `reason_type` (color-coded Tag), `attempts`, `status` (`PENDING` Amber, `REPLAYED_SUCCESS` Green, `REPLAY_FAILED` Red), `created_at`, `replayed_at`, `Actions`.
- `Drawer` (`width={640}`) containing:
  - `Alert` showing exact `error_message` and `reason_type` classification guidance (e.g., *"Fix JSON structure below before replaying"* for `INVALID_FORMAT`; *"Ensure target service is NORMAL before replaying"* for `MAX_RETRY_EXCEEDED`).
  - JSON Editor (`raw_message` pretty-printed; handles both `object` and raw `string` when JSON was malformed).
  - Live `JSON.parse` validation indicator.
  - **Replay Button** + **Confirmation `Modal`**:
    - Displays `dlq_id`, `event_id`, target destination (`entry.destination` or *"All matched destinations"* if `destination === "dlq"`), and whether payload was edited.
    - Displays **Replay Result Banner** (`200 REPLAYED_SUCCESS`, `400 INVALID_FORMAT`, or `502 REPLAY_FAILED`) with per-destination results.

### 5.4 Data Sources & API Mapping
- `GET /api/dlq?status=...&event_id=...&destination=...&limit=100` → `{ total, messages[] }`.
- `POST /api/dlq/{dlq_id}/replay`:
  - Empty body if unedited; JSON object body (`override_event`) if edited.
  - Note: Backend `engine.py` sends ONLY to `entry.destination` if it's a valid service (`finance`/`lms`/`notification`), or re-routes all destinations if `entry.destination === "dlq"`.

### 5.5 Duplicate Replay Prevention & Edge Cases
- **Mandatory Guard 1:** When `status === "REPLAYED_SUCCESS"`, the Replay button MUST be `disabled` with `Tooltip`: *"Already replayed successfully at {replayed_at}. Re-replay is disabled."*
- **Mandatory Guard 2:** While `POST /api/dlq/{dlq_id}/replay` is in-flight, disable the Replay button and Modal OK button (`confirmLoading={true}`) to prevent double-clicks.
- **Mandatory Guard 3:** Always require explicit `Modal` confirmation before calling `/replay`.
- **Invalid JSON in Editor:** Disable Replay submit if JSON syntax is invalid (`JSON.parse` throws), showing exact syntax error.

---

## Screen 6 — Routing Rules (`/rules`)

### 6.1 Purpose
Display the authoritative Content-based Routing table (`R1`–`R4`) from `GET /api/routing-rules`, explain `R5` as the Schema Validation error branch, and provide a visual routing decision diagram.

### 6.2 Wireframe & Layout
```text
+------------------------------------------------------------------------------+
| Visual Routing Flow Diagram (Mermaid / Structured SVG)                       |
|  [Incoming Event] -> {Schema Valid?} --No (R5)--> [DLQ (0 retry, HTTP 400)]  |
|                           |--Yes--> [Match R1..R4] -> [Finance/LMS/Notif]    |
+------------------------------------------------------------------------------+
| Routing Rules Table (GET /api/routing-rules + R5 System Branch)              |
| Rule | Event Type           | Condition          | Destinations    | Desc    |
| R1   | registration.created | tuition_fee > 0    | finance, notif  | ...     |
| R2   | registration.created | tuition_fee == 0   | lms, notif      | ...     |
| R3   | payment.completed    | (default / null)   | lms, notif      | ...     |
| R4   | registration.canc..  | (default / null)   | fin, lms, notif | ...     |
| R5 * | *Invalid / Malformed*| Validation Error   | DLQ (0 retry)   | System  |
+------------------------------------------------------------------------------+
```

### 6.3 Ant Design Components
- `Card` with structured SVG/HTML decision tree diagram showing `Validator -> R5 (DLQ)` vs `Router -> R1..R4 -> Adapters`.
- `Table` (`pagination={false}`, `size="middle"`) rendering `rules[]` from `GET /api/routing-rules`, plus a clearly badged `R5` system row (`Tag color="error"` `"SYSTEM VALIDATION"`).
- `Tag`s for destinations (`finance`, `lms`, `notification`, `dlq`).
- `Descriptions` metadata bar showing `version` (`"1.0"`) and `description` from `routing_rules.json`.

### 6.4 Data Sources & API Mapping
- `GET /api/routing-rules` → `{ version, description, rules: [{ rule_id, event_type, condition: { field, operator, value } | null, destinations, description }] }`.
- `R5` is **not** in `routing_rules.json` (verified in `middleware/routing_rules.json` & `middleware/engine.py:290`); it is documented as a system-enforced branch in `engine.py`.

### 6.5 Interactions & Edge Cases
- **Middleware Offline:** Show `Alert` + `Empty` if `GET /api/routing-rules` fails; still allow viewing static `R5` explanation note.
- **Condition Formatting:** Map `gt` -> `>`, `eq` -> `==`, `ne` -> `!=`, `gte` -> `>=`, `lt` -> `<`, `lte` -> `<=`, `null` -> `Default (Always match)`.

---

## Screen 7 — Test Scenario Lab (`/lab`)

### 7.1 Purpose
Provide a structured, live-execution verification workbench for the 6 mandatory test scenarios (`EVT-0001`..`EVT-0006`) + DLQ Replay, recording real request/response evidence, retry timelines, and strict `PASS / FAIL / BLOCKED / NOT_RUN` verdicts.

### 7.2 Mandatory 6 Scenarios (from `README.md` §3.6)

| # | Scenario | `event_id` | Service Precondition | Expected Result |
| :---: | :--- | :---: | :--- | :--- |
| **1** | Hợp lệ 1 (`registration.created`, fee > 0) | `EVT-0001` | All `NORMAL` | `rule_matched: R1`, `overall_status: DELIVERED`, Finance & Notification `SUCCESS` (1 attempt) |
| **2** | Hợp lệ 2 (`payment.completed`) | `EVT-0002` | All `NORMAL` | `rule_matched: R3`, `overall_status: DELIVERED`, LMS & Notification `SUCCESS` (1 attempt) |
| **3** | Hợp lệ 3 (`registration.cancelled`) | `EVT-0003` | All `NORMAL` | `rule_matched: R4`, `overall_status: DELIVERED`, Finance, LMS & Notification `SUCCESS` (1 attempt) |
| **4** | Sai định dạng (`unknown.event`, empty payload) | `EVT-0004` | All `NORMAL` | HTTP `400`, `rule_matched: R5`, `INVALID_FORMAT`, `0` retry, `overall_status: SENT_TO_DLQ`, `dlq_id != null` |
| **5** | Lỗi tạm thời phục hồi | `EVT-0005` | Finance `TRANSIENT_FAIL` (`fail_times=2`) | Finance fails attempts 1 & 2 (`503` -> `RETRYING`), succeeds attempt 3 (`200` -> `SUCCESS`); Notification `SUCCESS` |
| **6** | Lỗi kéo dài vào DLQ + Replay | `EVT-0006` | Finance `PERSISTENT_FAIL` -> then `NORMAL` + Replay | Finance fails 3 attempts (`MAX_RETRY_EXCEEDED` -> DLQ, `PARTIAL_DLQ`); after Finance `NORMAL`, Replay returns `REPLAYED_SUCCESS` |

### 7.3 Wireframe & Layout
```text
+------------------------------------------------------------------------------+
| Lab Controls: [Run Selected] [Reset Results] | MW: [ONLINE] | Note: Live API |
+----------------------------------+-------------------------------------------+
| Scenario List (span=10)          | Evidence & Timeline Inspector (span=14)   |
|  1. EVT-0001 Hợp lệ 1  [NOT_RUN] |  Scenario 5: Lỗi tạm thời phục hồi        |
|  2. EVT-0002 Hợp lệ 2  [NOT_RUN] |  Verdict: [NOT_RUN] | [▶ Run Scenario]    |
|  3. EVT-0003 Hợp lệ 3  [NOT_RUN] |  Expected: ...                            |
|  4. EVT-0004 Sai đ/dạng[NOT_RUN] |  Actual: (Run to capture live evidence)   |
|  5. EVT-0005 Transient [NOT_RUN] |  ---------------------------------------- |
|  6. EVT-0006 Persistent[NOT_RUN] |  Tabs:                                    |
|                                  |   [Request/Response] [Retry Timeline]     |
|                                  |   [Replay Result (Scenario 6)]            |
+----------------------------------+-------------------------------------------+
```

### 7.4 Ant Design Components
- Left `List` / `Card`s for Scenarios 1–6 with status `Tag` (`NOT_RUN` Neutral, `PASS` Green, `FAIL` Red, `BLOCKED` Amber).
- Right `Card` with:
  - `Descriptions` comparing **Expected Result** vs **Actual Result**.
  - `Steps` or `Timeline` (`AntD Timeline`) built from `GET /api/logs?event_id=EVT-000X` showing exact attempt timestamps, `http_status`, `status` (`RETRYING` -> `RETRYING` -> `SUCCESS`), and `latency_ms`.
  - `Tabs` for **Request / Response Evidence** (JSON), **Retry Timeline**, and **Replay Result** (for Scenario 6: "Step 1: Inject Persistent Fail & Send" -> "Step 2: Restore Finance NORMAL & Replay DLQ").
  - `Button type="primary"` ("Run Scenario") + "Export Evidence JSON" (downloads captured real responses for defense report).

### 7.5 Strict Truthfulness Rules & Edge Cases
- **NEVER show `PASS` on initial load:** Every scenario MUST initialize to `NOT_RUN`.
- **Live Assertion Only:** A scenario transitions to `PASS` **only** after the UI executes the real HTTP calls, inspects the real response + `GET /api/logs?event_id=...`, and all assertions pass.
- **BLOCKED State:** If Middleware `:8000` is offline, or if configuring target service fault mode (`:8001/api/finance/fault-mode`) fails (e.g., Finance `:8001` is down or CORS-blocked during Scenarios 5/6), mark the scenario `BLOCKED` with the exact failing endpoint and error message.
- **Unique `event_id` Option:** Provide an optional toggle *"Append timestamp suffix for clean re-runs"* (or query latest logs by `id DESC`) because `TRANSIENT_FAIL` tracks `fail_times` per `event_id` on TV1 services and SQLite accumulates logs across runs.
