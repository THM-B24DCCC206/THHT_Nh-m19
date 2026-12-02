# UX ACCEPTANCE CHECKLIST — University Integration Hub

> **Task:** `TV3-DESIGN-001`  
> **Purpose:** Verification gate for Frontend implementation (`dashboard/src/`) before live demo & defense.

---

## 1. Design System, Tokens & Shell
- [ ] Technical Dark Enterprise theme applied consistently via Ant Design `ConfigProvider` (`#0B0F17` canvas, `#121826` surface, `#1A2234` elevated).
- [ ] All semantic status tokens match `DESIGN_TOKENS.md` §4.2 (`SUCCESS`/`REPLAYED_SUCCESS` Green, `RETRYING` Amber, `FAILED_TO_DLQ`/`INVALID_FORMAT`/`NON_RETRYABLE`/`MAX_RETRY_EXCEEDED` Red, `UNKNOWN`/`OFFLINE`/`NOT_RUN` Neutral).
- [ ] No status relies solely on color; every badge includes an icon and explicit text label.
- [ ] Monospace font with `tabular-nums` is used for `event_id`, `dlq_id`, `rule_id`, `http_status`, `latency_ms`, `timestamp`, and JSON blocks.
- [ ] Persistent sidebar + top header with live Middleware `:8000` health pill and Pending DLQ badge.
- [ ] Responsive layout verified at `1440px` (Desktop), `1280px` (Laptop), and `<1280px` (collapsed rail / stacked cards) with no horizontal page overflow.
- [ ] No decorative animations; `prefers-reduced-motion` respected.

## 2. Global States & Data Integrity
- [ ] **Loading:** `Skeleton` / `Spin` shown during initial fetch and button `loading` during async mutations.
- [ ] **Empty:** Meaningful `Empty` state with next-step CTA on Audit Logs, DLQ, and Service Records.
- [ ] **Error:** Backend HTTP `400`/`404`/`502`/`503` errors display exact `error` and `message` fields.
- [ ] **Offline:** Disconnecting Middleware (`:8000`) shows persistent offline banner, renders KPIs as `—` (never `0`), and disables dependent mutations.
- [ ] **Zero Mock Data:** No hardcoded fake KPIs, fake logs, or pre-populated `PASS` verdicts anywhere in the UI.

## 3. Screen-by-Screen Acceptance

### Screen 1 — Overview
- [ ] 4 KPIs (`total_logs`, `total_dlq`, `pending_dlq`, `replayed_dlq`) bound directly to `GET /api/health`.
- [ ] Architecture topology (`Producer -> Middleware -> Finance/LMS/Notification + DLQ`) reflects real API reachability.
- [ ] Retry/Timeout/Backoff card displays `max_retries` (`3`), `retry_backoff_seconds` (`[1.0, 2.0]`), `request_timeout_seconds` (`2.0`) from `GET /api/health`.
- [ ] DLQ attention block highlights when `pending_dlq > 0` and links to `/dlq?status=PENDING`.
- [ ] Recent activity table renders latest rows from `GET /api/logs?limit=10`.

### Screen 2 — Event Producer
- [ ] Supports all 3 valid `event_type`s (`registration.created`, `payment.completed`, `registration.cancelled`) with dynamic form fields + Raw/Malformed JSON mode.
- [ ] Request preview and JSON Editor are synchronized (with raw editing allowed for negative tests).
- [ ] Send button locks during in-flight retry execution (`POST /api/events`).
- [ ] Response inspector displays `rule_matched`, `results[]` destinations, and visually distinguishes `DELIVERED`, `PARTIAL_DLQ`, and `SENT_TO_DLQ`.

### Screen 3 — Service Control
- [ ] Renders 3 cards: Finance (`:8001`), LMS (`:8002`), Notification (`:8003`).
- [ ] Supports switching `NORMAL`, `TRANSIENT_FAIL` (with `fail_times`), and `PERSISTENT_FAIL` via `POST /api/<service>/fault-mode`.
- [ ] `fail_times` input is disabled unless `TRANSIENT_FAIL` is selected.
- [ ] Displays exact connection/CORS errors honestly when a target service is offline.
- [ ] Displays received event records from `GET /api/<service>/records` when available.

### Screen 4 — Audit Log Explorer
- [ ] Displays all required columns: `event_id`, `event_type`, `destination`, `attempt`, `http_status`, `status`, `latency_ms`, `created_at`, `is_replay`.
- [ ] Filters (`event_id`, `destination`, `status`, `is_replay`) work accurately.
- [ ] Clicking a row opens a detail `Drawer` showing full `rule_id` and `error_message`.

### Screen 5 — DLQ Management
- [ ] Lists DLQ entries from `GET /api/dlq` with `reason_type` (`INVALID_FORMAT`, `NON_RETRYABLE_ERROR`, `MAX_RETRY_EXCEEDED`).
- [ ] Payload inspector & JSON Editor allow fixing malformed `raw_message` before replay.
- [ ] Replay requires explicit confirmation `Modal` showing `dlq_id`, `event_id`, and target destination(s).
- [ ] Displays live Replay result (`REPLAYED_SUCCESS` vs `REPLAY_FAILED` with per-destination details).
- [ ] **Duplicate Replay Guard:** Replay button is disabled when `status === "REPLAYED_SUCCESS"` and locked while in-flight.

### Screen 6 — Routing Rules
- [ ] Dynamically renders `R1`–`R4` from `GET /api/routing-rules` with conditions and destination tags.
- [ ] Explicitly documents `R5` as the Schema Validator error branch (`0` retry -> DLQ).
- [ ] Includes a clear visual routing decision diagram.

### Screen 7 — Test Scenario Lab
- [ ] Lists all 6 mandatory scenarios (`EVT-0001`..`EVT-0006`) + Replay for Scenario 6.
- [ ] All scenarios start as `NOT_RUN` (never `PASS` before actual execution).
- [ ] Displays Expected Result vs Actual Result, Request/Response evidence, Retry Timeline (`GET /api/logs`), and Replay Result.
- [ ] Correctly transitions to `BLOCKED` if Middleware or required target service is unreachable.

## 4. Accessibility (WCAG 2.1 AA)
- [ ] Text contrast `>= 4.5:1` on `#121826` and `#090D14` surfaces.
- [ ] All interactive controls, table rows, tabs, and drawers are keyboard-navigable (`Tab`, `Enter`, `Esc`).
- [ ] Visible `:focus-visible` outline (`2px solid #3B82F6`) on all buttons, inputs, and links.
- [ ] Icon-only buttons and disabled controls have descriptive `aria-label` or `Tooltip`.
