# INTEGRATION TEST PLAN — University Integration Hub (Topic 12)

> **Task:** `TV3-POSTMAN-001`  
> **Scope:** End-to-End Integration Testing across Middleware (`:8000`) and Destination Services (`Finance :8001`, `LMS :8002`, `Notification :8003`).

---

## 1. Objectives & Preconditions

Verify Content-based Routing (`R1`–`R5`), Schema Validation, Bounded Retry (`MAX_RETRIES=3`, backoff `1s -> 2s`, timeout `2.0s`), Dead-Letter Queue (`DLQ`), and targeted Replay / Payload Correction using Postman (`University-Integration-Hub.postman_collection.json`).

### Preconditions
1. Middleware running on `http://localhost:8000` (`GET /api/health` -> `200 OK`).
2. TV1 Destination Services running cleanly (no conflicting process on `8001`–`8003`):
   - Finance on `http://localhost:8001`
   - LMS on `http://localhost:8002`
   - Notification on `http://localhost:8003`
3. Environment `Local.postman_environment.json` selected in Postman.

---

## 2. Test Execution Matrix & Expected Assertions

| Folder | Test Case | Target | Expected HTTP & Business Assertions | Status (Current Env) |
| :--- | :--- | :--- | :--- | :---: |
| **00 Preflight** | `00.1` Health | `:8000` | `200`, `status=OK`, `max_retries=3`, `backoff=[1,2]`, `timeout=2` | **PASS** (verified in `middleware/` & `:8000`) |
| **00 Preflight** | `00.2` Routing Rules | `:8000` | `200`, `rules` contains `R1`, `R2`, `R3`, `R4` | **PASS** |
| **00 Preflight** | `00.3a–c` Service Probes | `:8001–:8003` | `200` on `GET /api/{service}/records` | **BLOCKED** (TV1 `services/` missing) |
| **01 Normal** | `01.1–01.2` TC01 (`R1`) | `:8000` -> `:8001,:8003` | `200`, `rule_matched=R1`, `DELIVERED`, 2 `SUCCESS` logs (`attempt=1`, `is_replay=false`) | **BLOCKED** |
| **01 Normal** | `01.3–01.4` TC02 (`R3`) | `:8000` -> `:8002,:8003` | `200`, `rule_matched=R3`, `DELIVERED`, 2 `SUCCESS` logs | **BLOCKED** |
| **01 Normal** | `01.5–01.6` TC03 (`R4`) | `:8000` -> `:8001–:8003` | `200`, `rule_matched=R4`, `DELIVERED`, 3 `SUCCESS` logs | **BLOCKED** |
| **01 Normal** | `01.7–01.8` TC07 (`R2`, fee=0) | `:8000` -> `:8002,:8003` | `200`, `rule_matched=R2`, `DELIVERED`, Finance excluded | **BLOCKED** |
| **02 Invalid** | `02.1–02.2b` TC04 (Missing fields) | `:8000` | `400`, `R5`, `SENT_TO_DLQ`, `INVALID_FORMAT`, `attempt=0`, DLQ `PENDING` | **PASS** (Middleware-only) |
| **02 Invalid** | `02.3–02.5` Unknown/Malformed/NegFee | `:8000` | `400`, `R5`, `INVALID_FORMAT`, `dlq_id` persisted | **PASS** (Middleware-only) |
| **03 Retry** | `03.1–03.5` TC05 (`TRANSIENT_FAIL=2`) | `:8001` -> `:8000` | `200`, `DELIVERED`, Finance `attempts=3` (`2x RETRYING` + `1x SUCCESS`), `0` DLQ, restored `NORMAL` | **BLOCKED** |
| **04 Persistent** | `04.1–04.8` TC06 (`PERSISTENT_FAIL`) | `:8001` -> `:8000` | `200`, `PARTIAL_DLQ`, Finance `MAX_RETRY_EXCEEDED` -> DLQ; restore `NORMAL` -> Replay `REPLAYED_SUCCESS` only to `finance`, `is_replay=true` | **BLOCKED** |
| **05 DLQ Fix** | `05.1–05.3` Edit & Replay `INVALID_FORMAT` | `:8000` -> `:8001,:8003` | `400` -> edit JSON -> `200 REPLAYED_SUCCESS` to `finance` + `notification`, `2x is_replay=true` | **BLOCKED** (delivery needs `:8001,:8003`) |

---

## 3. Data Hygiene & Cleanup Rules

1. Every test request generates a unique `event_id` (`EVT-PM-TC0X-<timestamp>`) via Postman pre-request scripts so historical SQLite rows never collide.
2. Fault-injection folders (`03` and `04`) include explicit `Restore Finance NORMAL` requests at the end of their flow.
3. Do not run bulk SQLite deletions during live integration testing; inspect by `event_id` query parameter (`?event_id={{...}}`).
