# BUG REPORT — University Integration Hub (`TV3-QA-001`)

> **Date:** 2026-12-02  
> **Scope:** Visual, Responsive, Browser & Functional issues identified during `TV3-QA-001`.

---

## BUG-QA-001 — Mobile Sider Trigger Overlapped Breadcrumb & Header Clipped Status Badges
- **Severity:** Medium
- **Status:** **FIXED** (CSS-only in `dashboard/src/styles/index.css`)
- **Steps to Reproduce:**
  1. Open `http://localhost:5173/overview` at `390x844` mobile viewport.
  2. Observe top-left Breadcrumb (`Trang chủ / Tổng quan`) and top-right header status pills.
- **Expected Result:** Hamburger trigger does not cover Breadcrumb text; header `ONLINE` and `Pending DLQ` badge remain visible without clipping.
- **Actual Result (Before Fix):** AntD `Sider` zero-width trigger overlapped `"Trang chủ"`; `.pending-link` was hidden leaving an orphaned red badge `1`; `.page-heading` squeezed `"Raw / malformed mode"` into 1-word-per-line on `/producer`.
- **Evidence:** [mobile-390-overview.png](../evidence/ui-qa/mobile-390-overview.png), [mobile-390-producer.png](../evidence/ui-qa/mobile-390-producer.png) (re-verified clean after fix).
- **Suspected Component:** `dashboard/src/styles/index.css`
- **Recommended Fix:** Applied `flex-wrap: wrap` to `.page-heading`, `padding-left: 42px` to `.app-content .ant-breadcrumb` (`max-width: 991px`), and `height: auto; flex-wrap: wrap` to `.app-header` (`max-width: 576px`).

---

## BUG-QA-002 — Producer Form Send Button Bypasses Required Field Validation (`course_code` / `tuition_fee`)
- **Severity:** Medium
- **Status:** **FIXED** (resolved in `TV3-FIX-001`)
- **Steps to Reproduce:**
  1. Navigate to `/producer`.
  2. Clear `Course code` or `Tuition fee` while keeping `Student ID` filled.
  3. Click `Gửi sự kiện`.
- **Expected Result:** AntD `Form` validates `rules={[{ required: true }]}` and highlights missing required fields before sending in Form mode.
- **Actual Result:** Button uses `onClick={() => void send()}` with `disabled={!rawMode && !values.student_id}`, bypassing `form.validateFields()`, so missing `course_code` or `tuition_fee` is sent to Middleware and rejected with HTTP 400 (`INVALID_FORMAT` -> DLQ).
- **Evidence:** Verified in `dashboard/src/pages/ProducerPage.tsx` line 35.
- **Suspected Component:** `dashboard/src/pages/ProducerPage.tsx`
- **Recommended Fix:** Call `await form.validateFields()` inside `send()` when `!rawMode`.

---

## BUG-QA-003 — `DlqPage` Filter UI & `LogsPage` URL Query Params Not Synced After Mount
- **Severity:** Low
- **Status:** **FIXED** (resolved in `TV3-FIX-001`)
- **Steps to Reproduce:**
  1. Navigate to `/dlq`, then click the header `Pending DLQ` link (`/dlq?status=PENDING`).
  2. Or navigate to `/logs?event_id=EVT-0001`.
- **Expected Result:** Filter `Select` / `Input` reflects URL query parameters (`status=PENDING`, `event_id=EVT-0001`) and filters accordingly.
- **Actual Result:** `DlqPage` only reads `initialStatus` in `Form.initialValues` (does not sync `form.setFieldValue` on param change); `LogsPage` does not read `useSearchParams()`.
- **Evidence:** Verified in `dashboard/src/pages/DlqPage.tsx` lines 16–18 and `dashboard/src/pages/LogsPage.tsx` lines 10–14.
- **Suspected Component:** `dashboard/src/pages/DlqPage.tsx`, `dashboard/src/pages/LogsPage.tsx`
- **Recommended Fix:** Sync `form.setFieldsValue(...)` in `useEffect` when `searchParams` change.

---

## BUG-QA-004 — Ant Design v6 Deprecated Prop Warnings in Browser Console
- **Severity:** Low
- **Status:** **FIXED** (resolved in `TV3-FIX-001`)
- **Steps to Reproduce:**
  1. Open DevTools Console and navigate through `/overview`, `/logs`, `/dlq`, `/test-lab`.
- **Expected Result:** Zero Ant Design deprecation warnings in console.
- **Actual Result:** Console logs repeated warnings: `[antd: Space] direction is deprecated -> orientation`, `[antd: Alert] message is deprecated -> title`, `[antd: Drawer] width is deprecated -> size`, `[antd: List] deprecated`.
- **Evidence:** Captured in headless Chrome `Runtime.consoleAPICalled` during `browser_qa.py`.
- **Suspected Component:** `OverviewPage.tsx`, `ProducerPage.tsx`, `ServicesPage.tsx`, `LogsPage.tsx`, `DlqPage.tsx`, `RoutingRulesPage.tsx`, `TestLabPage.tsx`
- **Recommended Fix:** Update `Space direction` -> `orientation`, `Alert message` -> `title`, `Drawer width` -> `size` for `antd@6.1.0`.

---

## BUG-QA-005 — Missing `favicon.ico` Causes 404 Network Error
- **Severity:** Low
- **Status:** **FIXED** (resolved in `TV3-FIX-001`)
- **Steps to Reproduce:**
  1. Load `http://localhost:5173/overview` with Network panel open.
- **Expected Result:** Favicon loads with `200` or inline SVG icon is configured in `index.html`.
- **Actual Result:** `GET http://localhost:5173/favicon.ico` returns `404 Not Found`.
- **Evidence:** Captured in Chrome CDP `Network.responseReceived`.
- **Suspected Component:** `dashboard/index.html` / `dashboard/public/`
- **Recommended Fix:** Add `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,..." />` in `dashboard/index.html`.

---

## TV3-FIX-001 Resolution — 2026-12-02

- `BUG-QA-002`: **FIXED** — Form mode calls `form.validateFields()` before POST and matches required fields/numeric bounds in `validator.py`. Raw mode remains an explicit exception.
- `BUG-QA-003`: **FIXED** — Logs/DLQ filters use URL query parameters as the source of truth; direct links, refresh, clear, and Back/Forward trigger the same form/API state.
- `BUG-QA-004`: **FIXED** — Migrated Ant Design v6 props (`orientation`, `title`, `size`) and replaced deprecated `List` usage.
- `BUG-QA-005`: **FIXED** — Added an inline SVG favicon; no standalone asset or extra request is needed.
- Raw event ID reuse: **FIXED** — normal sends always prepare a new ID; Raw mode exposes an explicit “new ID” action and a visible choice to renew or deliberately retain an ID.
- Replay error typing: **FIXED** — success, `REPLAY_FAILED`, `DLQ_NOT_FOUND`, `INVALID_JSON_BODY`, and `INVALID_FORMAT` use a discriminated union and safe narrowing.
- Replay double-submit: **FIXED** — an immediate ref lock supplements loading/disabled UI guards.
- Duplicate health polling: **FIXED** — Header and Overview consume one shared `HealthProvider`; polling stops on provider unmount.

---

## TV3-FIX-002 Resolution — 2026-12-02

- `DlqPage.test.tsx` stabilization: **FIXED** — stabilized DLQ replay regression test; all 9/9 Vitest tests, `typecheck`, `lint`, and `vite build` pass.
