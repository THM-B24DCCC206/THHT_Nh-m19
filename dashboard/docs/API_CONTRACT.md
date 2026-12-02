# API Contract — TV3-001

Nguồn xác thực: mã nguồn tại `middleware/` ở commit hiện tại. README chỉ được dùng để đối chiếu yêu cầu nghiệp vụ.

## Quy ước chung

- Base URL mặc định: `http://localhost:8000` (`VITE_MIDDLEWARE_URL`).
- JSON được gửi và nhận qua HTTP. Middleware hiện cho phép CORS từ mọi origin.
- Các API đọc hỗ trợ `AbortSignal`. API client đặt timeout 15 giây vì một request gửi event có thể gồm 3 lần gọi đích, mỗi lần timeout 2 giây, cộng backoff 1 + 2 giây.
- Axios không được cấu hình retry. `POST /api/events` và replay không tự gửi lại để tránh tạo tác dụng phụ trùng.
- HTTP status thể hiện kết quả transport/API; `overall_status` thể hiện kết quả nghiệp vụ nhiều đích. HTTP 200 vẫn có thể đi kèm `PARTIAL_DLQ` hoặc `SENT_TO_DLQ`.

## Middleware

### `GET /api/health`

Trả `200` với `service`, `status`, `timestamp`, cấu hình retry/đích và:

```json
{
  "summary": {
    "total_logs": 0,
    "total_dlq": 0,
    "pending_dlq": 0,
    "replayed_dlq": 0
  }
}
```

### `POST /api/events`

Body bắt buộc có `event_id` không rỗng, `event_type` thuộc ba loại hỗ trợ, `timestamp` không rỗng và `payload.student_id`. Validator còn kiểm tra `course_code`, `tuition_fee >= 0` cho đăng ký; `course_code`, `amount_paid > 0` cho thanh toán; `course_code` cho hủy đăng ký.

- Hợp lệ: HTTP `200`; `overall_status` là `DELIVERED`, `PARTIAL_DLQ` hoặc `SENT_TO_DLQ`; `results` chứa kết quả theo đích.
- JSON/schema sai: HTTP `400`, `overall_status=SENT_TO_DLQ`, `error=INVALID_FORMAT`, có `dlq_id`, `results=[]`.
- Không khớp rule: HTTP `400`, `error=NO_ROUTING_RULE_MATCHED`.

Mỗi delivery result có `destination`, `status`, `attempts`, `http_status`, `error_message`; nhánh lỗi còn có thể có `reason_type`, `dlq_id`.

### `GET /api/logs`

Query tùy chọn: `event_id`, `destination`, `status`, `limit` (1–500, mặc định 100). Response là `{ "total": number, "logs": AuditLog[] }`, không phải một array trực tiếp. Log gồm `id`, event/rule/destination, `attempt`, `status`, HTTP/error/latency, `is_replay`, `created_at`.

### `GET /api/dlq`

Query tùy chọn: `status`, `event_id`, `destination`, `limit` (1–500, mặc định 100). Response là `{ "total": number, "messages": DlqMessage[] }`. `raw_message` có thể là JSON object hoặc chuỗi JSON hỏng; frontend phải giữ kiểu `unknown`.

### `POST /api/dlq/{dlq_id}/replay`

Body có thể rỗng hoặc là event object đã sửa. Thành công trả HTTP `200`, `status=REPLAYED_SUCCESS`. Payload còn sai trả `400`; bản ghi không tồn tại trả `404`; delivery replay thất bại trả `502`. API này không được client tự retry.

### `GET /api/routing-rules`

Trả object gồm `version`, `description`, `rules`. Mỗi rule có `rule_id`, `event_type`, `condition` nullable, `destinations`, `description`.

## Destination Services

README cam kết Finance `:8001`, LMS `:8002`, Notification `:8003` với:

- `POST /api/{service}/fault-mode`
- `GET /api/{service}/records`

Không có thư mục `services/` trong workspace nên field response và endpoint health chưa thể xác minh. Client chỉ khai báo response là `unknown`; không gọi health dịch vụ đích.

## Khác biệt README và mã nguồn

- README gọi đây là “5 API quản trị”; mã nguồn có thêm `GET /api/health`, tổng cộng 6 endpoint frontend sử dụng.
- README mô tả lỗi 4xx là “0 retry”; mã nguồn vẫn ghi lần gửi đầu tiên là `attempts=1`, nhưng không thực hiện lần gửi bổ sung. UI không nên hiển thị đây là 0 lần gửi.
- README chưa mô tả đầy đủ validation theo từng event type; validator thực tế nghiêm ngặt hơn như liệt kê ở trên.
- Dịch vụ đích chỉ tồn tại dưới dạng contract README, chưa có mã nguồn để xác thực.
