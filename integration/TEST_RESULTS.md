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
