# INTEGRATION REPORT — Group 19 (Topic 12)

> **Task:** `INT-002` (Validation of `origin/develop` including `d99fe97` & `5b715e8`; prior `INT-001` results on `integration/group19` belong to the pre-`develop` baseline)  
> **Branch:** `integration/develop-validation`  
> **Date:** 2026-12-02  

---

## 1. Integrated Commits
- **TV2 (Middleware Core — `main`):** `4dcc937`
- **TV1 (Destination Services — `origin/feature/tv1-services`):** `38ade35`
- **TV3 (Dashboard, Tests, Postman, Docs — `origin/feature/tv3-dashboard`):** `970cd3d`
- **Merge Conflicts:** `0` (clean fast-forward + `ort` merge into `integration/group19`).

## 2. Automated Test Suites
- **Middleware (`middleware/test_middleware.py`):** `11/11 PASSED`
- **Services (`services/test_services.py`):** `8/8 PASSED`
- **Frontend (`dashboard/`):** `typecheck`, `lint`, `vitest run` (`3` files, `9/9 PASSED`), `vite build` (`PASS`).

## 3. Full-Stack End-to-End Verification (`TC01`–`TC10`)
Executed against live isolated processes (`Finance :18001`, `LMS :18002`, `Notification :18003`, `Middleware :18000`, `Dashboard :15173`):
- **TC01 (`R1` Paid Registration):** `PASS` (`DELIVERED`, Finance & Notification `records` verified)
- **TC02 (`R3` Payment Completed):** `PASS` (`DELIVERED`)
- **TC03 (`R4` Registration Cancelled):** `PASS` (`DELIVERED`, all 3 services)
- **TC04 (`R5` Invalid Message):** `PASS` (`HTTP 400`, `INVALID_FORMAT`, `attempt=0`, DLQ)
- **TC05 (`TRANSIENT_FAIL=2`):** `PASS` (`503` x2 -> `200` on attempt 3, `RETRYING` x2 + `SUCCESS`, `0` DLQ)
- **TC06 (`PERSISTENT_FAIL` + Replay):** `PASS` (`PARTIAL_DLQ` -> `NORMAL` -> `REPLAYED_SUCCESS` only to `["finance"]`)
- **TC07 (`R2` Free Registration):** `PASS` (`tuition_fee=0` -> LMS + Notification)
- **TC08 (Idempotency):** `PASS` (duplicate `event_id` did not duplicate Finance record, count=`1`)
- **TC09 (Malformed JSON):** `PASS` (`HTTP 400`, `R5`, `INVALID_FORMAT`)
- **TC10 (DLQ Edit & Replay):** `PASS` (`REPLAYED_SUCCESS`)

## 4. Browser QA Summary
- **Dashboard (`http://127.0.0.1:15173`):** Connected to live Middleware (`http://127.0.0.1:18000`), `0` console errors, `0` uncaught JS exceptions, `0` CORS errors.
- **Evidence:** Saved in `integration/evidence/` (`int-overview.png`, `int-logs.png`, `int-dlq.png`, `int001_results.json`).

---

## 5. Final Demo Acceptance Run (`FINAL-DEMO-001` — 2026-12-04)

> **Distinction from Historical Runs:** Sections 1–4 above preserve the original `INT-002` validation baseline (`2026-12-02`). This section records the final pre-submission acceptance run (`2026-12-04`) executed on `main` using QA ports (`15173`, `18000`–`18003`).

### 5.1. Resolved Environment Issue
- **Root Cause of Prior `BLOCKED` State:** Port `8001` on the local Windows machine is occupied by `com.docker.backend` / `dllhost`, and the Dashboard dev server had previously been invoked without `--port` (`vite.js 15173`) and without `VITE_*_URL` environment variables, causing Vite to bind port `5173` and query `8000`–`8003`.
- **Resolution:** Started all 5 processes on isolated QA ports (`15173` Dashboard with `--port 15173 --strictPort` and `VITE_*_URL=http://localhost:18000..18003`; `18000` Middleware; `18001`–`18003` Destination Services). No business logic was modified.

### 5.2. Verified Scenarios (Real Browser Chrome CDP, `1440x900`)
- **TC01 (`R1` Paid Registration):** `PASS` (`EVT-TC01-1796401267919-151b7685`, `HTTP 200`, `DELIVERED`)
- **TC02 (`R3` Payment Completed):** `PASS` (`EVT-TC02-1796401270055-9d7c2324`, `HTTP 200`, `DELIVERED`)
- **TC03 (`R4` Registration Cancelled):** `PASS` (`EVT-TC03-1796401271712-05495b35`, `HTTP 200`, `DELIVERED`)
- **TC04 (`R5` Invalid Format):** `PASS` (`EVT-TC04-1796401273273-16a91bc9`, `HTTP 400`, `SENT_TO_DLQ`)
- **TC05 (`TRANSIENT_FAIL=2`):** `PASS` (`EVT-TC05-1796401274500-1430e5e2`, `HTTP 200`, `DELIVERED`, Audit Logs verified with 2x `RETRYING` + attempt 3 `SUCCESS`)
- **TC06 (`PERSISTENT_FAIL` + Replay):** `PASS` (`EVT-TC06-1796401278906-0263116d`, `HTTP 200`, `PARTIAL_DLQ` -> `REPLAYED_SUCCESS` only to `finance`)
- **TC12 (Fault Mode Sync — Probe & Reload):** `PASS` (verified both via `Probe tất cả` button without page reload and via full page reload)
- **TC13 (Restore & Refresh `NORMAL`):** `PASS` (all 3 services `ONLINE` and `NORMAL`)
- **Postman CLI (`newman`):** Not installed in local environment (`SKIPPED`).
- **Evidence Package:** `integration/evidence/final-demo/` (`12` verified PNGs + `final-demo-results.json`).
