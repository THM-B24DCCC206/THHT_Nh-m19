# INTEGRATION ISSUES — Group 19 (`INT-001`)

1. **Port `8001` Conflict on Local Test Machine (Environment Issue):**
   - **Observation:** An unrelated pre-existing process on the local machine occupies port `8001` (`HTTP 404: Cannot GET /api/finance/records`), preventing `services/run_all.py` from binding Finance on default port `8001`.
   - **Mitigation:** Verified full integration on clean isolated QA ports (`18000`–`18003`, `15173`) via environment variables without modifying any source code. Freeing port `8001` is required before running `services/run_all.py` with default ports.
2. **TV1 Enhancements Beyond Initial README Contract (Compatible):**
   - TV1 added `GET /api/{service}/health`, `GET /api/{service}/fault-mode`, and `DELETE /api/{service}/records`, plus `CORSMiddleware(allow_origins=["*"])`.
   - Frontend (`ServicesPage.tsx`) remains 100% compatible (uses `GET /api/{service}/records` and `POST /api/{service}/fault-mode`).
3. **DLQ Replay Backend Idempotency (`middleware/engine.py`):**
   - Backend `POST /api/dlq/{dlq_id}/replay` still allows re-replaying `REPLAYED_SUCCESS` entries; Frontend `DlqPage.tsx` enforces the UI guard.
4. **Resolved — Dashboard Startup & Port `8001` Conflict (`DEMO-FIX-001` / `FINAL-DEMO-001`, 2026-12-04):**
   - **Observation:** Port `8001` was occupied by `com.docker.backend` / `dllhost` on Windows, and launching `npm run dev 15173` without `--port` caused Vite to treat `15173` as a root path and fall back to port `5173` with default `8000`–`8003` API URLs, causing `Test Scenario Lab` (`TC03`, `TC05`, `TC06`) to appear `BLOCKED`.
   - **Resolution:** Verified full system on QA ports (`15173` using `vite.js --port 15173 --strictPort` with `VITE_MIDDLEWARE_URL` / `VITE_FINANCE_URL` / `VITE_LMS_URL` / `VITE_NOTIFICATION_URL` pointing to `18000`–`18003`). All scenarios `TC01`–`TC06`, `TC12`, `TC13` passed on real browser without modifying any business logic.
