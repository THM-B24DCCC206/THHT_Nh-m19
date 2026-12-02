# Integration Issues

## OPEN / BLOCKED

### INT-001 — Frontend Phase 1 không có trong branch

- Trạng thái: OPEN
- Bằng chứng: trước thay đổi, `git ls-tree` và filesystem đều không có `dashboard/`.
- Ảnh hưởng: TV3-001 phải tạo foundation mới thay vì tiếp tục từ scaffold đã nêu trong yêu cầu.

### INT-002 — Chưa có mã nguồn Destination Services

- Trạng thái: BLOCKED
- Bằng chứng: workspace và HEAD không có thư mục `services/`.
- Runtime 2026-12-02: Finance `GET /records` trả HTTP 404; LMS và Notification không kết nối được.
- Ảnh hưởng: chưa xác minh được response của records/fault-mode, endpoint health, CORS hoặc hành vi runtime tại cổng 8001–8003. Frontend giữ response là `unknown`, probe records trung thực và không gọi service health.

### INT-003 — Diễn giải số lần thử với lỗi 4xx

- Trạng thái: OPEN (cần thống nhất wording UI/docs)
- README nói lỗi 4xx “0 retry”; implementation gửi đúng một lần rồi lưu `attempts=1`.
- Ảnh hưởng: giao diện nên ghi “không thử lại” thay vì “0 lần gửi”.

### INT-004 — Không có phân trang phía server

- Trạng thái: OPEN
- `/api/logs` và `/api/dlq` chỉ có `limit`, không có offset/cursor; `total` là số phần tử của kết quả đã giới hạn, không phải tổng số bản ghi toàn hệ thống.
- Ảnh hưởng: task sau không được trình bày `total` như tổng toàn bộ hoặc làm phân trang giả.

### INT-005 — Bundle framework chung còn lớn

- Trạng thái: OPEN, không chặn TV3-001
- Bảy page đã được lazy-load riêng, nhưng chunk framework chung hiện khoảng 813 kB (265 kB gzip); Vite vẫn cảnh báo vượt 500 kB.
- Ảnh hưởng: thời gian tải lần đầu có thể cao trên mạng chậm. Chỉ tối ưu sâu khi có budget/performance measurement, tránh manual chunk config không có số liệu.

### INT-006 — Visual automation không khả dụng

- Trạng thái: BLOCKED cho visual QA tự động
- Native pipe của Computer Use không tồn tại trong môi trường hiện tại.
- Ảnh hưởng: đã kiểm tra build và HTTP route nhưng chưa tuyên bố đã kiểm tra pixel/layout trong browser thật.

## Đã xác minh

- Middleware có CORS và 6 endpoint frontend cần dùng.
- Health summary có đủ `total_logs`, `total_dlq`, `pending_dlq`, `replayed_dlq`.
- `/api/logs` trả `{total, logs}`; `/api/dlq` trả `{total, messages}`.
- Replay cho phép body rỗng hoặc event object đã sửa.
