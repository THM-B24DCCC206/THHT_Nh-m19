# Integration Middleware — Phần triển khai của TV2 (Chủ đề 12)

Dịch vụ trung tâm chịu trách nhiệm:
- **Schema Validation:** Chặn thông điệp sai định dạng / JSON hỏng -> ghi log `INVALID_FORMAT` -> đẩy thẳng vào **DLQ** (0 retry).
- **Content-based Message Router:** Đọc bảng luật tách biệt trong [routing_rules.json](./routing_rules.json) (`R1`–`R4`).
- **Endpoint Adapters & Retry Engine:** Gửi sự kiện tới `Finance (:8001)`, `LMS (:8002)`, `Notification (:8003)` với `timeout = 2s`, tự động **Retry tối đa 3 lần** kèm backoff (`1s`, `2s`) cho lỗi tạm thời (`5xx`/timeout/mất kết nối); lỗi kéo dài vượt ngưỡng hoặc `4xx` được chuyển vào **DLQ**.
- **Audit Log & DLQ Store (SQLite):** Lưu toàn bộ lịch sử định tuyến/retry và hỗ trợ **Replay** thông điệp từ DLQ (chỉ gửi lại đúng đích bị lỗi để tránh gửi trùng sang đích đã thành công).

## Cài đặt & chạy (PowerShell)

```powershell
cd d:\TichHopHeThong\middleware
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app:app --port 8000 --reload
```

- Swagger UI tự động (rất tiện test nhanh / bàn giao cho TV1 & TV3): `http://localhost:8000/docs`
- Chạy toàn bộ bộ kiểm thử tự động:
```powershell
cd d:\TichHopHeThong\middleware
.\.venv\Scripts\pytest.exe -v
```

## 5 REST API bàn giao cho TV3 & Postman

| Method | Endpoint | Chức năng |
| :---: | :--- | :--- |
| `POST` | `/api/events` | Tiếp nhận sự kiện, validate, route, retry & đẩy DLQ nếu lỗi |
| `GET` | `/api/logs` | Xem Audit Log (`?event_id=&destination=&status=`) |
| `GET` | `/api/dlq` | Xem danh sách Dead-Letter Queue (`?status=PENDING`) |
| `POST` | `/api/dlq/{dlq_id}/replay` | Xử lý lại thông điệp từ DLQ (có thể gửi kèm JSON đã sửa) |
| `GET` | `/api/routing-rules` | Lấy bảng luật định tuyến hiện tại |
| `GET` | `/api/health` | Kiểm tra trạng thái Middleware & thống kê nhanh |
