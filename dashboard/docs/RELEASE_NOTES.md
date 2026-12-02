# RELEASE NOTES — University Integration Hub (TV3)

> **Version:** `0.1.0` (`feature/tv3-dashboard`)  
> **Date:** 2026-12-02  
> **Scope:** Phần việc Thành viên 3 (Frontend Dashboard, Automated Regression Tests, Postman Collection, Design & QA Documentation).

---

## 1. Chức năng đã triển khai (Implemented)

- **Design System & Architecture (`dashboard/docs/design/`):** Bộ tài liệu `DESIGN_SPEC.md`, `DESIGN_TOKENS.md`, `SCREEN_REQUIREMENTS.md`, `UX_ACCEPTANCE_CHECKLIST.md` theo Dark Enterprise Theme với Ant Design v6.
- **7 Màn hình vận hành (`dashboard/src/pages/`):**
  1. `OverviewPage`: 4 KPI từ `/api/health`, cấu hình retry/backoff/timeout, topology, cảnh báo DLQ pending, recent logs, shared `HealthProvider`.
  2. `ProducerPage`: Dynamic form cho 3 event types, Raw/Malformed mode, kiểm tra `form.validateFields()`, Request preview & Response inspector (`DELIVERED` / `PARTIAL_DLQ` / `SENT_TO_DLQ`).
  3. `ServicesPage`: Probe `/api/{service}/records`, cấu hình fault mode (`NORMAL`, `TRANSIENT_FAIL` + `fail_times`, `PERSISTENT_FAIL`), hiển thị `OFFLINE`/`UNVERIFIED` trung thực.
  4. `LogsPage`: Bảng Audit Log chi tiết theo `attempt`, filter API + client `is_replay`, đồng bộ URL query params và Detail Drawer.
  5. `DlqPage`: Danh sách DLQ, JSON Editor sửa payload, modal xác nhận Replay, khóa double-submit và khóa replay lại `REPLAYED_SUCCESS`.
  6. `RoutingRulesPage`: Bảng luật `R1`–`R4` động từ `/api/routing-rules`, sơ đồ luồng và mô tả nhánh `R5`.
  7. `TestLabPage`: Runner cho 6 kịch bản (`TC01`–`TC06`), khởi tạo `NOT_RUN`, timeline audit logs và xuất JSON evidence.
- **Bug Fixes (`TV3-FIX-001` & `TV3-QA-001`):** Đã xử lý `BUG-QA-001` (responsive mobile CSS) và `BUG-QA-002` → `BUG-QA-005` + duplicate health polling / replay double-submit lock.
- **Automated Regression Tests (`dashboard/src/pages/*.test.tsx`):** Vitest + Testing Library cho `ProducerPage`, `DlqPage`, `UrlFilters`.
- **Postman Suite (`dashboard/postman/`):** `University-Integration-Hub.postman_collection.json` (35 requests / 6 folders) + `Local.postman_environment.json` + `INTEGRATION_TEST_PLAN.md`.

---

## 2. Chức năng đã kiểm thử thành công (Verified PASS)

- **Quality Gates:** `npm run typecheck`, `npm run lint`, `npm test` (Vitest), `npm run build` (xem chi tiết kết quả chạy tại `TV3-GIT-001`).
- **Browser QA (Headless Chrome CDP):** 7/7 màn hình + 404 route không tràn ngang tại `1920x1080`, `1440x900`, `1366x768`, `390x844`; `0` uncaught JS exceptions.
- **Middleware Live Integration (`http://localhost:8000`):**
  - `GET /api/health`, `GET /api/routing-rules`, `GET /api/logs`, `GET /api/dlq` hoạt động đúng contract.
  - **TC04 (`INVALID_FORMAT` -> R5 -> DLQ):** **PASS** trên trình duyệt (`HTTP 400`, `attempt=0`).
  - **Retry & Non-Retryable thực tế:** Xác minh qua Event Producer (`R1`: Finance `404` -> `NON_RETRYABLE` 1 attempt; Notification `504` -> `RETRYING` x2 -> `MAX_RETRY_EXCEEDED` attempt 3).

---

## 3. Chức năng chưa được nghiệm thu (BLOCKED — Chưa có TV1 Services)

- **TC01, TC02, TC03** (Normal routing `R1`/`R3`/`R4` tới Finance `:8001`, LMS `:8002`, Notification `:8003`).
- **TC05** (`TRANSIENT_FAIL` phục hồi ở attempt 3 trên Finance).
- **TC06** (`PERSISTENT_FAIL` -> DLQ -> khôi phục `NORMAL` -> Replay `200 REPLAYED_SUCCESS`).
- **Service Control Fault Injection** và **Folder 01, 03, 04, 05** trong Postman Collection.

---

## 4. Vấn đề cần phối hợp với TV1 và TV2

- **Với TV1:** Bổ sung thư mục `services/` (`Finance :8001`, `LMS :8002`, `Notification :8003`) đáp ứng đủ endpoint và bật `CORSMiddleware` theo [TV1_HANDOFF_CHECKLIST.md](./TV1_HANDOFF_CHECKLIST.md); giải phóng port `8001` khỏi process lạ trước khi demo.
- **Với TV2:** Lưu ý `POST /api/dlq/{dlq_id}/replay` hiện chưa chặn re-replay ở backend nếu `status == REPLAYED_SUCCESS` (UI đã khóa an toàn); `GET /api/logs` và `/api/dlq` giới hạn tối đa 500 bản ghi không có offset.
