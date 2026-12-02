# TV3-002 Implementation Progress

| Module | Status | Verification | API mismatch / note |
| --- | --- | --- | --- |
| 1. Overview | DONE | TypeScript + production build PASS | Target service status remains UNVERIFIED because Middleware health does not probe them. |
| 2. Event Producer | DONE | TypeScript + production build PASS | HTTP 400 is retained in the response inspector; it is not treated as a network failure. |
| 3. Service Control | DONE / runtime dependency BLOCKED | TypeScript + production build PASS | Uses GET records as the only verified connectivity probe; no fault-mode readback endpoint. |
| 4. Audit Log Explorer | DONE | TypeScript + production build PASS | Backend has no offset/cursor; API filters are exact-match and `is_replay` is filtered client-side. |
| 5. DLQ Management | DONE | TypeScript + production build PASS | UI blocks REPLAYED_SUCCESS and double-submit; backend itself still permits duplicate replay. |
| 6. Routing Rules | DONE | TypeScript + production build PASS | R1–R4 are live API data; R5 is explicitly labeled as the engine validation branch. |
| 7. Test Scenario Lab | DONE / live execution not auto-run | TypeScript + production build PASS | All cases start NOT_RUN; fault scenarios restore Finance NORMAL in finally and record cleanup failure. |

All seven pages are route-level lazy loaded. Live scenario execution is deliberately user-triggered because it mutates fault mode, sends events and can create DLQ records.

## Runtime verification — 2026-12-02

- Seven application routes and the not-found route were served successfully by Vite.
- Middleware health, logs, DLQ and routing-rules read endpoints returned HTTP 200.
- Finance records probe returned HTTP 404; LMS and Notification refused connection. Service-dependent scenarios remain BLOCKED and were not auto-run.
- Browser visual automation was unavailable because the native Computer Use pipe was not present; no visual result is claimed.

## Live test evidence

- TC04 executed once with `EVT-TV3-TC04-1796203657962`: HTTP 400, `R5`, `SENT_TO_DLQ`, `INVALID_FORMAT`.
- Audit verification: one `INVALID_FORMAT` row with `attempt=0`.
- DLQ verification: one `INVALID_FORMAT` entry with `attempts=0`.
- TC01–TC03 and TC05–TC06 were not run because required destination services were unavailable; they remain BLOCKED/NOT RUN rather than receiving false PASS results.
