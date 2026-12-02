# TEST MATRIX — University Integration Hub (`TV3-QA-001`)

> **Date:** 2026-12-02  
> **Rule:** Zero fake PASS results. Scenarios requiring unavailable destination services (`:8001`, `:8002`, `:8003`) are marked `BLOCKED`.

---

## A. Screen & Responsive QA Matrix

| ID | Area / Screen | Test Case | Viewport(s) | Status | Evidence |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `UI-01` | Global Shell | Sidebar, Header, Breadcrumb, no horizontal overflow | `1920`, `1440`, `1366`, `390` | **PASS** | `mobile-390-overview.png` (after CSS fix) |
| `UI-02` | Overview | 4 KPIs from `GET /api/health`, config card, topology (`UNVERIFIED` targets), recent logs | `1920`, `1440`, `1366`, `390` | **PASS** | `desktop-1920-overview.png` |
| `UI-03` | Event Producer | 3 event types, Raw/Malformed mode -> `400`, `R5`, `INVALID_FORMAT`, `SENT_TO_DLQ` | `1920`, `1440`, `390` | **PASS** | `producer-raw-r5-response.png` |
| `UI-04` | Event Producer | Required field validation (`course_code`, `tuition_fee`) before submit | `1440` | **FAIL** | `BUG-QA-002` |
| `UI-05` | Service Control | Honest `OFFLINE` / `UNVERIFIED` display & disabled `Áp dụng mode` when unreachable | `1920`, `1440`, `390` | **PASS** | `desktop-1920-services.png` |
| `UI-06` | Service Control | Live fault-mode injection (`NORMAL`, `TRANSIENT_FAIL`, `PERSISTENT_FAIL`) & records | `1440` | **BLOCKED** | Target services `:8001–:8003` unavailable |
| `UI-07` | Audit Log Explorer | Table columns, sorting, filtering, row click opens Detail Drawer (`560px`) | `1920`, `1440`, `1366` | **PASS** | `logs-detail-drawer.png` |
| `UI-08` | DLQ Management | Pending list, `Chi tiết` Drawer, JSON editor, Replay button & duplicate-replay guard | `1920`, `1440`, `1366` | **PASS** | `desktop-1920-dlq.png`, `dlq-replay-confirm-modal.png` |
| `UI-09` | Routing Rules | `R1`–`R4` from `GET /api/routing-rules` + `R5` system validation card + flow diagram | `1920`, `1440`, `390` | **PASS** | `desktop-1920-routing-rules.png` |
| `UI-10` | Not Found (`*`) | Unknown route renders AntD 404 Result with return-to-overview CTA | `1920`, `1440`, `390` | **PASS** | `desktop-1920-not-found.png` |

---

## B. 6 Mandatory Integration Scenarios (`Test Scenario Lab`)

| Scenario | `event_id` Tested | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **TC01** Hợp lệ 1 (`registration.created`, `tuition_fee > 0`) | `EVT-TC01-1796208209685-1f1f1e2a` | `R1`, `DELIVERED`, Finance & Notification `SUCCESS` (attempt 1) | `Prerequisite/API bị chặn: HTTP 404: Cannot GET /api/finance/records` | **BLOCKED** | `testlab-tc01-blocked.png` |
| **TC02** Hợp lệ 2 (`payment.completed`) | — | `R3`, `DELIVERED`, LMS & Notification `SUCCESS` (attempt 1) | Not executed (LMS `:8002` & Notification `:8003` connection refused) | **BLOCKED** | Probe `ERR_CONNECTION_REFUSED` |
| **TC03** Hợp lệ 3 (`registration.cancelled`) | — | `R4`, `DELIVERED`, Finance, LMS & Notification `SUCCESS` | Not executed (All 3 target services unavailable) | **BLOCKED** | Probe `ERR_CONNECTION_REFUSED` |
| **TC04** Sai định dạng (`unknown.event`, empty payload) | `EVT-TC04-1796208072451-25273c58` | HTTP `400`, `R5`, `INVALID_FORMAT`, `attempt=0`, `SENT_TO_DLQ` | `Khớp toàn bộ assertion: 400 SENT_TO_DLQ` (Audit log `attempt=0`, DLQ `attempts=0`) | **PASS** | `testlab-tc04-pass.png` |
| **TC05** Finance lỗi tạm thời (`TRANSIENT_FAIL`, `fail_times=2`) | — | Finance `RETRYING` x2 -> `SUCCESS` attempt 3; overall `DELIVERED` | Not executed (Finance `:8001` unavailable) | **BLOCKED** | `services/` absent |
| **TC06** Finance lỗi kéo dài + Replay (`PERSISTENT_FAIL` -> `NORMAL`) | — | Finance `MAX_RETRY_EXCEEDED` -> DLQ; Replay `REPLAYED_SUCCESS` | Not executed (Finance `:8001` unavailable) | **BLOCKED** | `services/` absent |
