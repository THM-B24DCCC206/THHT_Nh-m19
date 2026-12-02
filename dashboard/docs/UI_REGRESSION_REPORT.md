# UI REGRESSION REPORT — University Integration Hub (`UI-QA-002`)

> **Date:** 2026-12-02  
> **Branch:** `fix/tv3-dashboard-ui` (based on `origin/develop` + `UI-FIX-001`)  
> **Scope:** Visual Regression, Responsive Testing (6 viewports), Bounding-Box Verification & GitHub Release.

---

## 1. Initial UI Issues & Root Causes

1. **Overview KPI Cards Uneven Height:** Description text wrapping caused KPI cards in the same row to have inconsistent heights.
2. **Overview Row-2 Cards Uneven Height:** `Cấu hình Middleware` and `Integration topology` cards did not stretch to match row height (`height: 100%`).
3. **DLQ Table Overflow & Overlap:** Long `event_id` (30–80 chars) and long `reason_type` (`MAX_RETRY_EXCEEDED`, `NON_RETRYABLE_ERROR`) lacked `tableLayout="fixed"`, explicit column widths, and ellipsis, causing wrapping/crowding near `Attempts`, `Status`, and `Action`.
4. **Reason Tag Semantic Color Mismatch (Caught in QA):** `DlqPage.tsx`'s shortened labels (`MAX_RETRY`, `INVALID`) were not listed in `StatusTag.tsx`'s `error` set, causing them to render in blue (`processing`) instead of red (`error`).

---

## 2. Changes Applied

### Codex (`UI-FIX-001`)
- `dashboard/src/pages/OverviewPage.tsx` & `dashboard/src/styles/index.css`: Added `.kpi-card` (`height: 100%`, `min-height: 132px`, flex column layout) and `.kpi-description`.
- `dashboard/src/pages/DlqPage.tsx`: Added `tableLayout="fixed"`, explicit column widths (`220`, `130`, `160`, `90`, `170`, `190`, `120`), `ellipsis={{ tooltip: value }}` for `Event ID`, `reasonLabel()` + `Tooltip` for `Reason`, centered `Attempts`, and `fixed: "right"` for `Action`.

### Antigravity Minimal QA Fixes (`UI-QA-002`)
- `dashboard/src/components/StatusTag.tsx`: Added `"MAX_RETRY"` and `"INVALID"` to the `error` semantic set so shortened DLQ reason tags render in Red.
- `dashboard/src/pages/OverviewPage.tsx` & `dashboard/src/styles/index.css`: Added `.equal-height-card { height: 100%; }` to `Cấu hình Middleware` and `Integration topology` cards.

---

## 3. Responsive & Bounding-Box Verification Results

| Viewport | Overview Overflow | KPI Heights (px) | Row-2 Heights (px) | DLQ Overflow | DLQ Cell Overlap |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `1920x1080` | `false` | `[145, 145, 145, 145]` | `[221, 221]` | `false` | `false` |
| `1440x900` | `false` | `[145, 145, 145, 145]` | `[223, 223]` | `false` | `false` |
| `1366x768` | `false` | Equal (1-row) | Equal | `false` | `false` |
| `1280x720` | `false` | Equal (1-row) | Equal | `false` | `false` |
| `768x1024` | `false` | 2x2 grid | Stacked | `false` | Internal scroll (`fixed: right` Action) |
| `390x844` | `false` | `[145, 145, 145, 145]` | Stacked (`221`, `299`) | `false` | Internal scroll (`fixed: right` Action) |

- All 7 screens (`/overview`, `/producer`, `/services`, `/logs`, `/dlq`, `/routing-rules`, `/test-lab`) had `overflowX: false`, `0` console errors, and `0` uncaught JS exceptions.

---

## 4. Evidence Screenshots (`dashboard/evidence/ui-fix-002/`)

- Overview: [overview-1920.png](../evidence/ui-fix-002/overview-1920.png), [overview-1440.png](../evidence/ui-fix-002/overview-1440.png), [overview-1366.png](../evidence/ui-fix-002/overview-1366.png), [overview-1280.png](../evidence/ui-fix-002/overview-1280.png), [overview-mobile.png](../evidence/ui-fix-002/overview-mobile.png)
- DLQ Table & Modals: [dlq-1920.png](../evidence/ui-fix-002/dlq-1920.png), [dlq-1366.png](../evidence/ui-fix-002/dlq-1366.png), [dlq-1280.png](../evidence/ui-fix-002/dlq-1280.png), [dlq-mobile.png](../evidence/ui-fix-002/dlq-mobile.png), [dlq-long-event-id.png](../evidence/ui-fix-002/dlq-long-event-id.png), [dlq-reason-status-alignment.png](../evidence/ui-fix-002/dlq-reason-status-alignment.png), [dlq-detail-drawer.png](../evidence/ui-fix-002/dlq-detail-drawer.png), [dlq-replay-modal.png](../evidence/ui-fix-002/dlq-replay-modal.png)
- Service Control Sync: [services-fault-mode-sync.png](../evidence/ui-fix-002/services-fault-mode-sync.png)
