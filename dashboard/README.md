# University Integration Hub — Dashboard (TV3)

## 1. Giới thiệu University Integration Hub
**University Integration Hub** là giao diện giám sát, điều khiển và kiểm thử tích hợp dành cho **Chủ đề 12: Xây dựng Middleware định tuyến và xử lý thông điệp lỗi** (Nhóm 19 — Học phần *Nhập môn Tích hợp Hệ thống*, PTIT).

## 2. Mục tiêu của Dashboard
- Giám sát trạng thái hoạt động, cấu hình retry/backoff và số liệu Audit Log / Dead-Letter Queue (DLQ) từ Middleware (`:8000`).
- Gửi sự kiện nghiệp vụ (`registration.created`, `payment.completed`, `registration.cancelled`) hoặc thông điệp lỗi chủ đích để kiểm chứng định tuyến theo nội dung (`R1`–`R5`).
- Điều khiển chế độ giả lập lỗi (`NORMAL`, `TRANSIENT_FAIL`, `PERSISTENT_FAIL`) và xem lịch sử bản ghi trên 3 dịch vụ đích (`Finance :8001`, `LMS :8002`, `Notification :8003`).
- Tra cứu Audit Log ở cấp từng lần thử (`attempt`) và quản lý, chỉnh sửa JSON, Replay an toàn các bản ghi DLQ.
- Thực thi và thu thập bằng chứng trực tiếp cho 6 kịch bản kiểm thử bắt buộc trong **Test Scenario Lab**.

## 3. Công nghệ sử dụng
- **Frontend:** React 19, TypeScript 5.9, Vite 7, React Router 7
- **UI Framework:** Ant Design 6 (`antd` + `@ant-design/icons`) — Dark Enterprise Theme
- **HTTP Client:** Axios 1.13
- **Testing & Quality:** Vitest 5, Testing Library (`@testing-library/react`, `@testing-library/jest-dom`), ESLint 9

## 4. Yêu cầu môi trường
- **Node.js:** `^20.19.0` hoặc `>=22.12.0` (theo Vite 7)
- **Python:** `>=3.10` (để chạy Middleware FastAPI tại `middleware/`)
- **Trình duyệt hiện đại** (Chrome / Edge)

## 5. Hướng dẫn cài đặt
```powershell
cd dashboard
npm ci
```

## 6. Hướng dẫn cấu hình `.env`
```powershell
Copy-Item .env.example .env
```
Nội dung mặc định của [.env.example](./.env.example):
```env
VITE_MIDDLEWARE_URL=http://localhost:8000
VITE_FINANCE_URL=http://localhost:8001
VITE_LMS_URL=http://localhost:8002
VITE_NOTIFICATION_URL=http://localhost:8003
```
*(Không lưu secret hoặc thông tin nhạy cảm trong `.env`.)*

## 7. Hướng dẫn khởi chạy Frontend
```powershell
cd dashboard
npm run dev
```
Truy cập URL do Vite cung cấp (mặc định `http://localhost:5173`).

## 8. Hướng dẫn khởi chạy Middleware
```powershell
cd middleware
.\.venv\Scripts\uvicorn.exe app:app --host 0.0.0.0 --port 8000
```
- Swagger UI: `http://localhost:8000/docs`
- Để chạy đầy đủ `Service Control` và các kịch bản `TC01–TC03`, `TC05–TC06`, cần khởi chạy thêm 3 dịch vụ đích của TV1 tại `:8001` (Finance), `:8002` (LMS), `:8003` (Notification) có bật CORS.

## 9. Danh sách 7 module
1. **Overview (`/overview`):** 4 KPI từ `GET /api/health`, cấu hình retry/backoff/timeout, sơ đồ topology, cảnh báo DLQ pending, nhật ký gần đây.
2. **Event Producer (`/producer`):** Form động cho 3 loại event + chế độ Raw/Malformed JSON, Request preview, Response inspector (`DELIVERED` / `PARTIAL_DLQ` / `SENT_TO_DLQ`).
3. **Service Control (`/services`):** Thẻ Finance/LMS/Notification, probe `GET /api/<service>/records`, cấu hình `NORMAL` / `TRANSIENT_FAIL` (`fail_times`) / `PERSISTENT_FAIL`.
4. **Audit Log Explorer (`/logs`):** Bảng log theo từng `attempt`, lọc API (`event_id`, `destination`, `status`), lọc `is_replay`, đồng bộ URL query và Drawer chi tiết.
5. **DLQ Management (`/dlq`):** Danh sách lỗi DLQ, phân loại `reason_type`, JSON Editor sửa payload, modal xác nhận Replay và khóa replay trùng cho `REPLAYED_SUCCESS`.
6. **Routing Rules (`/routing-rules`):** Bảng luật `R1`–`R4` lấy trực tiếp từ `GET /api/routing-rules`, sơ đồ luồng và nhánh kiểm tra schema `R5`.
7. **Test Scenario Lab (`/test-lab`):** Chạy thủ công 6 kịch bản bắt buộc (`TC01`–`TC06`), hiển thị `NOT_RUN` / `PASS` / `FAIL` / `BLOCKED`, timeline retry và xuất JSON evidence.

## 10. Các API được tích hợp
- **Middleware (`:8000`):** `GET /api/health`, `POST /api/events`, `GET /api/logs`, `GET /api/dlq`, `POST /api/dlq/{dlq_id}/replay`, `GET /api/routing-rules` (xem [API_CONTRACT.md](./docs/API_CONTRACT.md)).
- **Destination Services (`:8001`–`:8003`):** `GET /api/{service}/records`, `POST /api/{service}/fault-mode` (xem [TV1_HANDOFF_CHECKLIST.md](./docs/TV1_HANDOFF_CHECKLIST.md)).

## 11. Hướng dẫn import Postman Collection
1. Mở Postman → **Import** 2 file:
   - [University-Integration-Hub.postman_collection.json](./postman/University-Integration-Hub.postman_collection.json)
   - [Local.postman_environment.json](./postman/Local.postman_environment.json)
2. Chọn Environment **University Integration Hub — Local**.
3. Xem hướng dẫn chi tiết tại [postman/README.md](./postman/README.md) và [INTEGRATION_TEST_PLAN.md](./docs/INTEGRATION_TEST_PLAN.md).

## 12. Hướng dẫn chạy automated tests
```powershell
cd dashboard
npm run typecheck
npm run lint
npm test
npm run build
```
*(Ghi chú: `npm test` chạy Vitest/jsdom với API mock có chủ đích cho regression UI; không thay thế integration test thật với Middleware và TV1.)*

## 13. Kết quả kiểm thử thực tế
- **Typecheck / Lint / Vitest / Build:** Đạt (chi tiết trong [RELEASE_NOTES.md](./docs/RELEASE_NOTES.md)).
- **Browser & Integration QA (`TV3-QA-001` & `TV3-VERIFY-002`):**
  - 7/7 màn hình render đúng tại `1366x768`, `1920x1080`, và `390x844` (không tràn ngang, không JS exception).
  - **TC04 (`INVALID_FORMAT` -> R5 -> DLQ):** **PASS** trên Middleware thật (`attempt=0`, `HTTP 400`).
  - **Retry Middleware thực tế:** Xác minh qua Event Producer (`R1` -> Finance `404 NON_RETRYABLE` 1 attempt; Notification `504` `RETRYING` x2 -> `MAX_RETRY_EXCEEDED` attempt 3).
  - **TC01–TC03, TC05–TC06 & Replay `200 REPLAYED_SUCCESS`:** **BLOCKED** do chưa có `services/` của TV1.

## 14. Các hạn chế và blocker còn tồn tại
- Chưa có thư mục `services/` (`Finance :8001`, `LMS :8002`, `Notification :8003`) trong repository.
- Trên máy kiểm thử có một process khác (không thuộc TV1) đang chiếm port `8001` (`HTTP 404: Cannot GET /api/finance/records`).
- Backend `POST /api/dlq/{dlq_id}/replay` chưa tự chặn replay lại bản ghi `REPLAYED_SUCCESS` (hiện đang được bảo vệ ở tầng UI).

## 15. Ảnh minh chứng giao diện
- `dashboard/evidence/verify-002/1920-overview.png` — Overview (`1920x1080`)
- `dashboard/evidence/verify-002/1366-overview.png` — Overview (`1366x768`)
- `dashboard/evidence/verify-002/1920-producer-live-retry.png` — Event Producer & Retry thực tế
- `dashboard/evidence/verify-002/1920-services.png` — Service Control (`OFFLINE` trung thực)
- `dashboard/evidence/verify-002/1920-logs-retry-drawer.png` — Audit Log Explorer & Detail Drawer
- `dashboard/evidence/verify-002/1920-routing-rules.png` — Routing Rules (`R1`–`R4` + `R5`)
- `dashboard/evidence/verify-002/1920-testlab-tc04-pass.png` — Test Scenario Lab (`TC04 PASS`)
- `dashboard/evidence/verify-002/1920-testlab-tc01-blocked.png` — Test Scenario Lab (`TC01 BLOCKED`)
- `dashboard/evidence/ui-qa/mobile-390-overview.png` — Responsive Mobile (`390x844`)
