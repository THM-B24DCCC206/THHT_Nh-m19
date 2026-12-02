# DESIGN TOKENS — University Integration Hub

> **Version:** 1.0.0  
> **Task:** `TV3-DESIGN-001`  
> **UI Framework Target:** React + TypeScript + Ant Design v5 (`antd` `ConfigProvider` + `theme.darkAlgorithm`)  
> **Theme Direction:** Technical Dark Enterprise (Observability / Message Queue Control Plane)

---

## 1. Theme Strategy & Contrast Principles

- **Primary Theme:** Technical Dark Enterprise (`#0B0F17` canvas, `#121826` surfaces, `#1A2234` elevated panels). Designed for long-duration monitoring, log inspection, JSON payload reading, and live demo projection without glare.
- **Contrast Standard:** Minimum **WCAG 2.1 AA** (`>= 4.5:1` for body text, `>= 3:1` for large text, icons, and UI borders).
- **Color Independence:** Status is **never** communicated by color alone. Every status token pairs a **color**, a **semantic icon**, and an **explicit monospace/uppercase label** (e.g., `[✓ SUCCESS]`, `[↻ RETRYING]`, `[✕ FAILED_TO_DLQ]`).

---

## 2. Surface, Border & Text Tokens

### 2.1 Surfaces (Dark Enterprise Hierarchy)

| Token Name | Hex | Usage | AntD `theme.token` Mapping |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0B0F17` | App background, main viewport canvas | `colorBgLayout` |
| `--bg-sidebar` | `#0E131F` | Persistent left navigation rail | `Layout.siderBg` |
| `--bg-surface` | `#121826` | Cards, tables, primary containers | `colorBgContainer` |
| `--bg-elevated` | `#1A2234` | Modals, drawers, popovers, dropdowns | `colorBgElevated` |
| `--bg-code` | `#090D14` | JSON editor, payload inspector, raw logs | Custom `.hub-code-surface` |
| `--bg-hover` | `#1F293D` | Table row hover, sidebar item hover | `controlItemBgHover` |
| `--bg-active` | `#24324B` | Selected sidebar item, active filter chip | `controlItemBgActive` |

### 2.2 Borders & Dividers

| Token Name | Hex / RGBA | Usage | AntD `theme.token` Mapping |
| :--- | :--- | :--- | :--- |
| `--border-subtle` | `#1E293B` | Card outlines, table cell dividers | `colorBorderSecondary` |
| `--border-default` | `#2D3B52` | Inputs, buttons, segmented controls | `colorBorder` |
| `--border-strong` | `#475569` | Focused panels, active topology nodes | Custom |
| `--border-focus` | `#3B82F6` | Keyboard focus ring (`2px solid`, `2px` offset) | `colorPrimaryBorder` |

### 2.3 Text Hierarchy

| Token Name | Hex | Contrast on `#121826` | Usage | AntD `theme.token` Mapping |
| :--- | :--- | :---: | :--- | :--- |
| `--text-primary` | `#F1F5F9` | ~15.4:1 | Headings, primary values, JSON keys/strings | `colorText` |
| `--text-secondary` | `#94A3B8` | ~6.4:1 | Labels, table headers, secondary metadata | `colorTextSecondary` |
| `--text-muted` | `#64748B` | ~3.6:1 | Placeholders, disabled hints, timestamps | `colorTextTertiary` |
| `--text-disabled` | `#475569` | — | Disabled controls | `colorTextDisabled` |

---

## 3. Brand & Interactive Accent Tokens

| Token Name | Hex | Usage | AntD `theme.token` Mapping |
| :--- | :--- | :--- | :--- |
| `--accent-primary` | `#3B82F6` | Primary CTA (`Send Event`, `Run Scenario`), active links | `colorPrimary` |
| `--accent-primary-hover` | `#60A5FA` | Primary button hover | `colorPrimaryHover` |
| `--accent-primary-bg` | `rgba(59, 130, 246, 0.14)` | Active nav pill, info callout background | `colorPrimaryBg` |
| `--accent-cyan` | `#06B6D4` | Routing rule badges (`R1`–`R4`), `is_replay` indicator | Custom |
| `--accent-cyan-bg` | `rgba(6, 182, 212, 0.14)` | Replay badge background | Custom |

---

## 4. Semantic Business Status Tokens

Every status emitted by `middleware/engine.py`, `middleware/database.py`, `middleware/app.py`, and `services/` (`README.md` Section 3.4–3.6) maps deterministically to a semantic token set.

### 4.1 Core Status Palette

| Semantic Category | Foreground | Background (Badge) | Border | AntD Tag / Status |
| :--- | :--- | :--- | :--- | :--- |
| **Green (Success)** | `#22C55E` | `rgba(34, 197, 94, 0.14)` | `rgba(34, 197, 94, 0.35)` | `success` (`#22C55E`) |
| **Amber (Warning / Retrying)** | `#F59E0B` | `rgba(245, 158, 11, 0.14)` | `rgba(245, 158, 11, 0.35)` | `warning` (`#F59E0B`) |
| **Red (Error / DLQ / Invalid)** | `#EF4444` | `rgba(239, 68, 68, 0.14)` | `rgba(239, 68, 68, 0.35)` | `error` (`#EF4444`) |
| **Neutral (Unknown / Offline / Not Run)** | `#94A3B8` | `rgba(148, 163, 184, 0.12)` | `rgba(148, 163, 184, 0.30)` | `default` |
| **Info (Active / Running / Pending)** | `#3B82F6` | `rgba(59, 130, 246, 0.14)` | `rgba(59, 130, 246, 0.35)` | `processing` |

### 4.2 Exact API Value → Token Mapping

#### A. Audit Log & Delivery Status (`POST /api/events` & `GET /api/logs`)
| API Value | Semantic Token | Icon | Notes |
| :--- | :--- | :--- | :--- |
| `SUCCESS` | Green (`--status-success`) | `CheckCircleOutlined` | Delivered with HTTP 2xx |
| `RETRYING` | Amber (`--status-retrying`) | `SyncOutlined` | Transient error (5xx / timeout / connect), waiting backoff |
| `FAILED_TO_DLQ` | Red (`--status-error`) | `CloseCircleOutlined` | Delivery result in `POST /api/events` |
| `INVALID_FORMAT` | Red (`--status-error`) | `ExclamationCircleOutlined` | Schema/JSON validation failed (`R5`, 0 retry) |
| `NON_RETRYABLE` | Red (`--status-error`) | `StopOutlined` | HTTP 4xx or missing adapter/rule (0 retry) |
| `MAX_RETRY_EXCEEDED` | Red (`--status-error`) | `WarningOutlined` | Exhausted `MAX_RETRIES=3`, pushed to DLQ |

#### B. Overall Event Status (`POST /api/events` → `overall_status`)
| API Value | Semantic Token | Meaning |
| :--- | :--- | :--- |
| `DELIVERED` | Green (`--status-success`) | All matched destinations returned `SUCCESS` |
| `PARTIAL_DLQ` | Amber (`--status-retrying`) | At least 1 destination `SUCCESS`, at least 1 `FAILED_TO_DLQ` |
| `SENT_TO_DLQ` | Red (`--status-error`) | Validation failed (`R5`) or all destinations failed to DLQ |

#### C. DLQ Record Status (`GET /api/dlq` & `POST /api/dlq/{dlq_id}/replay`)
| API Value | Semantic Token | Meaning |
| :--- | :--- | :--- |
| `PENDING` | Amber (`--status-retrying`) | Awaiting operator inspection/replay |
| `REPLAYED_SUCCESS` | Green (`--status-success`) | Re-driven successfully; Replay button MUST be disabled |
| `REPLAY_FAILED` | Red (`--status-error`) | Replay attempted but failed; editable & re-playable |

#### D. DLQ Reason Type (`GET /api/dlq` → `reason_type`)
| API Value | Semantic Token | Meaning |
| :--- | :--- | :--- |
| `INVALID_FORMAT` | Red (`--status-error`) | Malformed JSON or missing required fields (`R5`) |
| `NON_RETRYABLE_ERROR` | Red (`--status-error`) | 4xx rejection or unroutable event |
| `MAX_RETRY_EXCEEDED` | Amber/Red (`--status-error`) | Transient 5xx/timeout persisted across 3 attempts |

#### E. Target Service Fault Mode (`POST /api/<service>/fault-mode`)
| Mode | Semantic Token | Meaning |
| :--- | :--- | :--- |
| `NORMAL` | Green (`--status-success`) | Returns `200 OK` |
| `TRANSIENT_FAIL` | Amber (`--status-retrying`) | Returns `503` for `fail_times` attempts per `event_id`, then `200 OK` |
| `PERSISTENT_FAIL` | Red (`--status-error`) | Always returns `503` |
| `UNKNOWN / OFFLINE` | Neutral (`--status-neutral`) | Probe failed, CORS blocked, or service unreachable |

#### F. Test Scenario Lab Status (Client-side Test Runner)
| Status | Semantic Token | Rule |
| :--- | :--- | :--- |
| `PASS` | Green (`--status-success`) | **ONLY** when live execution assertions match expected result |
| `FAIL` | Red (`--status-error`) | Live execution completed but assertions did not match |
| `BLOCKED` | Amber (`--status-retrying`) | Prerequisite service/middleware unreachable or fault setup failed |
| `NOT_RUN` | Neutral (`--status-neutral`) | Initial state before user executes the scenario |

---

## 5. Typography Tokens

| Token | Font Stack | Size / Line-Height | Weight | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `--font-sans` | `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` | `14px / 20px` | 400 / 500 / 600 | General UI, labels, descriptions |
| `--font-mono` | `'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace` | `13px / 19px` | 400 / 500 | `event_id`, `rule_id`, JSON, HTTP status, `latency_ms`, `timestamp` |
| `--text-page-title` | `--font-sans` | `20px / 28px` | 600 | Screen header title |
| `--text-section-title` | `--font-sans` | `15px / 22px` | 600 | Card / Panel header |
| `--text-kpi-value` | `--font-mono` | `28px / 34px` | 700 | KPI numbers (`font-variant-numeric: tabular-nums`) |
| `--text-table-cell` | `--font-sans` / `--font-mono` | `13px / 18px` | 400 | Dense operational tables |
| `--text-badge` | `--font-mono` | `11px / 16px` | 600 | Status pills (`letter-spacing: 0.03em`) |

---

## 6. Spacing, Radius, Elevation & Motion

### 6.1 Spacing Scale (4px Base)
- `space-1`: `4px` (tight badge/icon gap)
- `space-2`: `8px` (inline control gap)
- `space-3`: `12px` (compact table cell padding, form item gap)
- `space-4`: `16px` (standard card internal padding, grid gutter)
- `space-5`: `20px` (section vertical gap)
- `space-6`: `24px` (page outer padding)

### 6.2 Border Radius
- `--radius-sm`: `4px` (status tags, code inline chips)
- `--radius-md`: `6px` (buttons, inputs, selects)
- `--radius-lg`: `8px` (cards, panels, JSON containers)
- `--radius-xl`: `12px` (modals, drawers)

### 6.3 Elevation & Shadows
- Avoid heavy drop shadows on dark surfaces; use `1px solid var(--border-subtle)` for card separation.
- Reserve subtle shadow (`0 12px 32px rgba(0, 0, 0, 0.45)`) exclusively for Drawers, Modals, and Dropdowns (`--bg-elevated`).

### 6.4 Motion (Minimal & Functional)
- **Rule:** No decorative animations, no bouncing KPIs, no continuous pulsing on healthy nodes.
- **Allowed:**
  - `150ms ease-out` on hover/focus transitions.
  - `Spin` icon only while an HTTP request or `RETRYING` attempt is actively in-flight.
  - Respect `@media (prefers-reduced-motion: reduce)` by disabling all transitions.

---

## 7. Ant Design `ConfigProvider` Reference Snippet

```ts
// Reference for dashboard implementation (do not copy mock data)
export const hubDarkTheme = {
  token: {
    colorBgLayout: '#0B0F17',
    colorBgContainer: '#121826',
    colorBgElevated: '#1A2234',
    colorBorder: '#2D3B52',
    colorBorderSecondary: '#1E293B',
    colorText: '#F1F5F9',
    colorTextSecondary: '#94A3B8',
    colorTextTertiary: '#64748B',
    colorPrimary: '#3B82F6',
    colorSuccess: '#22C55E',
    colorWarning: '#F59E0B',
    colorError: '#EF4444',
    borderRadius: 6,
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    fontFamilyCode: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
    fontSize: 14,
  },
};
```
