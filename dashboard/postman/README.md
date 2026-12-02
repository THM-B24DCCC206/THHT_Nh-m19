# Postman Integration Collection — University Integration Hub

Bộ Postman Collection & Environment chuẩn bị cho kiểm thử tích hợp end-to-end **Chủ đề 12 — Nhóm 19** (`Middleware :8000`, `Finance :8001`, `LMS :8002`, `Notification :8003`).

## Files

- `University-Integration-Hub.postman_collection.json` — Collection v2.1 gồm 6 thư mục (`00` đến `05`), tích hợp pre-request script sinh `event_id` duy nhất và test script kiểm tra toàn bộ assertion nghiệp vụ.
- `Local.postman_environment.json` — Environment local cho `localhost:8000`–`8003` và các biến `event_id` / `dlq_id` động (không chứa secrets).

## Cách sử dụng

1. Đảm bảo đã khởi chạy đủ 4 dịch vụ:
   - Middleware (`:8000`)
   - Finance (`:8001`), LMS (`:8002`), Notification (`:8003`) — xem [TV1_HANDOFF_CHECKLIST.md](../docs/TV1_HANDOFF_CHECKLIST.md).
2. Mở Postman → **Import** cả `University-Integration-Hub.postman_collection.json` và `Local.postman_environment.json`.
3. Chọn Environment **University Integration Hub — Local** ở góc phải trên.
4. Chạy **Collection Runner** theo đúng thứ tự thư mục `00 → 05` (hoặc từng thư mục):
   - **Folder 00 — Preflight:** Kiểm tra `/api/health`, `/api/routing-rules` và kết nối 3 dịch vụ đích.
   - **Folder 01 — Normal Scenarios:** `TC01`, `TC02`, `TC03`, `TC07` (miễn học phí `R2`) + xác minh Audit Logs.
   - **Folder 02 — Invalid Messages:** `TC04` thiếu trường, unknown `event_type`, malformed JSON, `tuition_fee < 0`.
   - **Folder 03 — Retry:** `TC05` (`TRANSIENT_FAIL`, `fail_times=2`) → xác minh `RETRYING` x2 + `SUCCESS` lần 3 + không tạo DLQ + khôi phục `NORMAL`.
   - **Folder 04 — Persistent Failure & DLQ:** `TC06` (`PERSISTENT_FAIL`) → `MAX_RETRY_EXCEEDED` → lưu `tc06_dlq_id` → khôi phục `NORMAL` → Replay đúng `finance` → xác minh `REPLAYED_SUCCESS` và `is_replay=true`.
   - **Folder 05 — DLQ Correction:** Tạo bản ghi `INVALID_FORMAT`, sửa payload JSON hợp lệ và Replay thành công.

## Lưu ý khi chạy lại nhiều lần

- Mỗi kịch bản tự sinh `event_id` duy nhất theo `Date.now()` (`EVT-PM-TC0X-<timestamp>`) nên không đè dữ liệu cũ trong SQLite.
- `Folder 03` và `Folder 04` có bước khôi phục `Finance` về `NORMAL` sau khi test lỗi. Nếu dừng giữa chừng, chạy lại request `Restore Finance NORMAL` trước khi chạy các kịch bản khác.
- Không chạy `Folder 01`, `03`, `04`, `05` nếu `services/` của TV1 chưa chạy (tránh gửi nhầm vào process lạ trên port `8001`).
