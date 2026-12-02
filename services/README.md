# Destination Services (`Finance`, `LMS`, `Notification`) — Phần triển khai của TV1 (Chủ đề 12)

Thư mục này triển khai **3 dịch vụ đích độc lập** trên 3 cổng riêng biệt kèm cơ sở dữ liệu SQLite riêng, cơ chế kiểm tra tính lũy đẳng (**Idempotency**) theo `event_id` và công tắc giả lập lỗi (**Fault Injection**) phục vụ kiểm thử **Retry** và **Dead-Letter Queue (DLQ)**.

## Cấu trúc thư mục

```text
services/
├── common/
│   ├── config.py            # Đọc cấu hình cổng/host/DB từ .env hoặc mặc định
│   ├── database.py          # Lưu trữ SQLite độc lập + chống xử lý trùng lặp theo event_id
│   ├── fault_injector.py    # Máy trạng thái lỗi NORMAL / TRANSIENT_FAIL / PERSISTENT_FAIL
│   └── service_factory.py   # Tạo FastAPI app, bật CORS và các endpoint chuẩn
├── finance_service/app.py   # Dịch vụ Tài chính (cổng 8001, finance.db)
├── lms_service/app.py       # Dịch vụ LMS (cổng 8002, lms.db)
├── notification_service/app.py # Dịch vụ Thông báo (cổng 8003, notification.db)
├── sample_events.json       # Dữ liệu mẫu đủ 6 kịch bản (+ bonus R2 miễn học phí)
├── run_all.py               # Script khởi chạy đồng thời cả 3 dịch vụ dưới dạng 3 tiến trình độc lập
└── test_services.py         # Bộ kiểm thử tự động cho 3 dịch vụ & tích hợp end-to-end với Middleware
```

## Cài đặt & Khởi chạy

### Cách 1: Khởi chạy đồng thời cả 3 dịch vụ (khuyến nghị)

**macOS / Linux:**
```bash
cd services
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python run_all.py
```

**Windows (PowerShell):**
```powershell
cd services
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\python.exe run_all.py
```

### Cách 2: Khởi chạy từng dịch vụ ở 3 terminal độc lập (Windows PowerShell / macOS / Linux)

```bash
# Terminal 1 — Finance (:8001)
cd services
uvicorn finance_service.app:app --host 0.0.0.0 --port 8001 --reload

# Terminal 2 — LMS (:8002)
cd services
uvicorn lms_service.app:app --host 0.0.0.0 --port 8002 --reload

# Terminal 3 — Notification (:8003)
cd services
uvicorn notification_service.app:app --host 0.0.0.0 --port 8003 --reload
```

> **Lưu ý trên macOS:** Trước khi chạy trên cổng `8001`–`8003`, đảm bảo không có tiến trình nào khác đang chiếm cổng (`lsof -i :8001-8003`).

## API Contract của mỗi dịch vụ (`{service}` = `finance` | `lms` | `notification`)

| Method | Endpoint | Chức năng |
| :---: | :--- | :--- |
| `POST` | `/api/{service}/events` | Tiếp nhận sự kiện JSON (kèm header `X-Attempt`, `X-Replay`), kiểm tra fault mode, xử lý nghiệp vụ & lưu SQLite idempotent |
| `GET` | `/api/{service}/records` | Xem danh sách sự kiện đã xử lý thành công + trạng thái fault mode hiện tại |
| `DELETE` | `/api/{service}/records` | Xóa lịch sử bản ghi & đặt lại fault mode về `NORMAL` (tiện reset giữa các lần demo) |
| `POST` | `/api/{service}/fault-mode` | Bật/tắt chế độ lỗi: `NORMAL`, `TRANSIENT_FAIL` (`fail_times` mặc định `2`), `PERSISTENT_FAIL` |
| `GET` | `/api/{service}/fault-mode` | Xem trạng thái fault mode hiện tại |
| `GET` | `/api/{service}/health` | Kiểm tra trạng thái sống của dịch vụ |

- Tất cả 3 dịch vụ đều bật `CORSMiddleware` (`allow_origins=["*"]`) để Dashboard (`:5173`) gọi trực tiếp từ trình duyệt.
- Swagger UI của từng dịch vụ:
  - Finance: `http://localhost:8001/docs`
  - LMS: `http://localhost:8002/docs`
  - Notification: `http://localhost:8003/docs`

## Chạy kiểm thử tự động

```bash
cd services
pytest -v
```

