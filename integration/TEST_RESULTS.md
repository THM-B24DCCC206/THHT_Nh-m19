# TEST RESULTS — Group 19 (`INT-001`)

| Test ID | Description | Result | Evidence |
| :--- | :--- | :---: | :--- |
| `MW-UNIT` | `middleware/pytest -v` (11 tests) | **PASS (11/11)** | `test_middleware.py` |
| `SVC-UNIT` | `services/pytest -v` (8 tests) | **PASS (8/8)** | `test_services.py` |
| `FE-GATE` | `typecheck`, `lint`, `vitest` (9/9), `vite build` | **PASS** | `dashboard/` |
| `TC01` | `registration.created` (`tuition_fee=1500000` -> `R1`) | **PASS** | `int001_results.json` |
| `TC02` | `payment.completed` (-> `R3`) | **PASS** | `int001_results.json` |
| `TC03` | `registration.cancelled` (-> `R4`) | **PASS** | `int001_results.json` |
| `TC04` | Invalid message (`R5`, `INVALID_FORMAT`, `attempt=0`) | **PASS** | `int001_results.json` |
| `TC05` | Finance `TRANSIENT_FAIL=2` (`503` x2 -> `200` attempt 3) | **PASS** | `int001_results.json` |
| `TC06` | Finance `PERSISTENT_FAIL` -> DLQ -> `NORMAL` -> Replay | **PASS** | `int001_results.json` |
| `TC07` | Free registration (`tuition_fee=0` -> `R2`) | **PASS** | `int001_results.json` |
| `TC08` | Idempotency (duplicate `event_id` -> 1 Finance record) | **PASS** | `int001_results.json` |
| `TC09` | Malformed JSON (`HTTP 400`, `R5`, `INVALID_FORMAT`) | **PASS** | `int001_results.json` |
| `TC10` | Edit `INVALID_FORMAT` in DLQ & Replay (`REPLAYED_SUCCESS`) | **PASS** | `int002_results.json` |
| `TC11` | Duplicate DLQ Replay (`REPLAYED_SUCCESS` -> HTTP `409 ALREADY_REPLAYED`, no target re-send) | **PASS** | `int002_results.json` |
| `TC12` | Change Fault Mode via API (`TRANSIENT_FAIL`, `fail_times=4`) & Probe sync | **PASS** | `int002-services-sync.png`, `int002-services-refresh.png` |
| `TC13` | Refresh `Service Control` & verify persisted Fault Mode | **PASS** | `int002-services-refresh.png` |

---

## Final Demo Acceptance Run (`FINAL-DEMO-001` — 2026-12-04)

> Executed on `main` via real Chrome (CDP `1440x900`) against QA ports (`15173`, `18000`–`18003`). Historical `INT-001`/`INT-002` results above remain preserved.

| Test ID | Event ID / Target | HTTP Status | Result | Evidence |
| :--- | :--- | :---: | :---: | :--- |
| `PRE-CHECK` | `FINANCE`, `LMS`, `NOTIFICATION` `ONLINE` & `NORMAL` | `200` | **PASS** | `evidence/final-demo/00-services-online-normal.png` |
| `TC01` | `EVT-TC01-1796401267919-151b7685` (`R1`, `DELIVERED`) | `200` | **PASS** | `evidence/final-demo/TC01-pass.png` |
| `TC02` | `EVT-TC02-1796401270055-9d7c2324` (`R3`, `DELIVERED`) | `200` | **PASS** | `evidence/final-demo/TC02-pass.png` |
| `TC03` | `EVT-TC03-1796401271712-05495b35` (`R4`, `DELIVERED`) | `200` | **PASS** | `evidence/final-demo/TC03-pass.png` |
| `TC04` | `EVT-TC04-1796401273273-16a91bc9` (`R5`, `SENT_TO_DLQ`) | `400` | **PASS** | `evidence/final-demo/TC04-pass.png` |
| `TC05` | `EVT-TC05-1796401274500-1430e5e2` (`2x RETRYING` + `SUCCESS` attempt 3) | `200` | **PASS** | `evidence/final-demo/TC05-pass.png`, `evidence/final-demo/TC05-audit-logs-retry.png` |
| `TC06` | `EVT-TC06-1796401278906-0263116d` (`PARTIAL_DLQ` -> `REPLAYED_SUCCESS`) | `200` | **PASS** | `evidence/final-demo/TC06-pass.png`, `evidence/final-demo/TC06-dlq-replayed-success.png` |
| `TC12-PROBE` | Click `Probe tất cả` after external `TRANSIENT_FAIL` (`fail_times=4`) | `200` | **PASS** | `evidence/final-demo/TC12-probe-fault-mode-sync.png` |
| `TC12-RELOAD` | Reload `Service Control` with `TRANSIENT_FAIL` (`fail_times=2`) | `200` | **PASS** | `evidence/final-demo/TC12-fault-mode-sync-transient.png` |
| `TC13` | Restore `NORMAL` & refresh `Service Control` | `200` | **PASS** | `evidence/final-demo/TC13-fault-mode-sync-normal.png` |
| `POSTMAN` | `University-Integration-Hub.postman_collection.json` | — | **SKIPPED** | `newman` / Postman CLI not installed in environment |

Structured machine-readable results: `integration/evidence/final-demo/final-demo-results.json`.
