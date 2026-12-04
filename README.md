# Bài Tập Lớn Cuối Kỳ — Nhập Môn Tích Hợp Hệ Thống

## Chủ đề 12: Xây dựng Middleware định tuyến và xử lý thông điệp lỗi

- **Học phần:** Nhập môn Tích hợp Hệ thống
- **Số lượng thành viên:** 03 thành viên
- **Tài liệu đề bài gốc:** [Chủ đề - sinh viên.docx](./Ch%E1%BB%A7%20%C4%91%E1%BB%81%20-%20sinh%20vi%C3%AAn.docx)

---

## 1. Mô tả bài toán

### 1.1. Bối cảnh và vấn đề đặt ra
Trong hệ thống thông tin trường đại học, khi phát sinh các sự kiện nghiệp vụ như **đăng ký học phần**, **hoàn tất thanh toán** hay **hủy đăng ký**, nhiều phân hệ độc lập (**Finance**, **LMS**, **Notification**) cần nhận thông tin để xử lý. Nếu hệ thống nguồn gửi trực tiếp tới từng phân hệ đích (Point-to-Point) sẽ phát sinh phụ thuộc chặt vào địa chỉ/luật định tuyến và dễ làm thất lạc dữ liệu khi một thông điệp sai định dạng hoặc một hệ thống đích gặp sự cố.

Bài toán đặt ra là xây dựng một **Middleware định tuyến và xử lý thông điệp lỗi** đứng ở giữa để tiếp nhận sự kiện, định tuyến theo nội dung (**Content-based Routing**), tự động thử lại (**Retry**) giới hạn đối với lỗi tạm thời và chuyển thông điệp không thể xử lý vào **Dead-Letter Queue (DLQ)** để theo dõi và xử lý tiếp.

### 1.2. Các yêu cầu chức năng cốt lõi
1. **Tiếp nhận 3 loại sự kiện nghiệp vụ:**
   - `registration.created` — Sinh viên đăng ký học phần mới.
   - `payment.completed` — Sinh viên hoàn tất thanh toán học phí.
   - `registration.cancelled` — Sinh viên hủy đăng ký học phần.
2. **Định tuyến theo bảng luật xác định trước (Content-based Routing):**
   - Dựa trên `event_type` và điều kiện trong `payload` (ví dụ `tuition_fee > 0` hay `== 0`), Middleware chuyển thông điệp đến đúng các hệ thống đích (`Finance`, `LMS`, `Notification`).
3. **Ghi nhật ký xử lý (Audit Logging):**
   - Ghi đầy đủ: `event_id`, `event_type`, đích nhận (`destination`), số lần thử (`attempt`), trạng thái (`SUCCESS`, `RETRYING`, `FAILED_TO_DLQ`), mã lỗi/nguyên nhân và thời điểm.
4. **Cơ chế Retry giới hạn & Dead-Letter Queue (DLQ):**
   - **Lỗi không thể khắc phục bằng thử lại** (sai định dạng JSON, thiếu trường bắt buộc, `event_type` không hợp lệ, hoặc đích trả `4xx`): **không retry**, chuyển thẳng vào **DLQ**.
   - **Lỗi tạm thời** (đích trả `503`/`504`, timeout, mất kết nối): **Retry tối đa 3 lần** kèm độ trễ chờ giữa các lần thử (`1s`, `2s`). Phục hồi được trong 3 lần thì hoàn tất; vượt ngưỡng 3 lần (lỗi kéo dài) thì chuyển vào **DLQ**.
5. **Theo dõi và xử lý tiếp thông điệp tại DLQ:**
   - Xem danh sách thông điệp lỗi trong DLQ (lý do lỗi, số lần thử, payload gốc) và cho phép **Replay / Re-drive** sau khi dịch vụ đích phục hồi hoặc dữ liệu đã được sửa.

### 1.3. Kiến thức lý thuyết cần trình bày trong báo cáo
- Các mẫu tích hợp (EIP): **Message Router**, **Content-based Routing**, **Message Channel**, **Endpoint/Adapter**, **Retry**, **Dead-Letter Queue (DLQ)**.
- **Phân biệt lỗi tạm thời (Transient Error)** và **lỗi không thể khắc phục bằng thử lại (Permanent / Non-retryable Error)**.
- Quy trình **giám sát, phân loại và xử lý tiếp thông điệp tại DLQ** (theo dõi cảnh báo, tìm nguyên nhân gốc, khắc phục dịch vụ/sửa dữ liệu, replay về luồng xử lý và lưu ý về tính lũy đẳng — *Idempotency*).

### 1.4. Sản phẩm cần nộp & Trọng số đánh giá
Hồ sơ nộp gồm 4 phần: (1) Báo cáo phân tích, kiến trúc & bảng luật định tuyến; (2) Mã nguồn, tệp cấu hình và dữ liệu giả lập; (3) Hướng dẫn cài đặt và chạy lại demo; (4) Bằng chứng kiểm thử đủ 6 kịch bản và nhận xét kết quả.

| Tiêu chí đánh giá | Trọng số |
| :--- | :---: |
| Kiến thức lý thuyết, hiểu nguyên lý và so sánh giải pháp | 20% |
| Phân tích bài toán, thiết kế kiến trúc và luồng dữ liệu | 15% |
| Demo hoạt động và thể hiện đúng cơ chế tích hợp | 35% |
| Kiểm thử, minh chứng và khả năng chạy lại | 15% |
| Thuyết trình, vấn đáp và mức độ hiểu của từng thành viên | 15% |

---

## 2. Kiến trúc hệ thống & Luồng xử lý

### 2.1. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart LR
    Producer["Event Producer / Dashboard UI / Postman"] -->|"POST /api/events (JSON)"| Validator

    subgraph Middleware["Integration Middleware (localhost:8000) - TV2"]
        Validator["Schema Validator"] -->|"Sai định dạng (0 retry)"| DLQ[("Dead-Letter Queue (DLQ)")]
        Validator -->|"Hợp lệ"| Router["Content-based Message Router (routing_rules.json)"]
        Router --> RetryEngine["Retry Engine (Max 3) & Endpoint Adapters"]
        RetryEngine -->|"Quá 3 lần / Lỗi 4xx"| DLQ
        RetryEngine --> AuditLog[("Audit Log Store (SQLite)")]
        Validator --> AuditLog
        DLQ -.->|"Replay / Re-drive"| Router
    end

    subgraph Targets["Hệ thống đích độc lập - TV1"]
        Finance["Finance Service (:8001)"]
        LMS["LMS Service (:8002)"]
        Notification["Notification Service (:8003)"]
    end

    RetryEngine -->|"Finance Adapter"| Finance
    RetryEngine -->|"LMS Adapter"| LMS
    RetryEngine -->|"Notification Adapter"| Notification

    Dashboard["Monitor & DLQ Dashboard UI - TV3"] -.->|"GET /api/logs, /api/dlq, POST /replay"| Middleware
```

### 2.2. Sơ đồ phân loại lỗi, Retry và DLQ

```mermaid
flowchart TD
    Start["Nhận thông điệp sự kiện (event_id)"] --> Validate{"Hợp lệ về cấu trúc & event_type?"}
    Validate -->|"Không (Malformed)"| DirectDLQ["Ghi Log: INVALID_FORMAT -> Đẩy thẳng vào DLQ (0 retry)"]
    Validate -->|"Có"| MatchRule["Tra bảng luật định tuyến -> Danh sách đích nhận"]
    MatchRule --> Send["Gửi tới từng đích qua Adapter (attempt = 1)"]
    Send --> CheckRes{"Kết quả phản hồi?"}
    CheckRes -->|"200 OK"| Done["Ghi Log: SUCCESS"]
    CheckRes -->|"4xx (Lỗi dữ liệu/nghiệp vụ)"| NonRetryDLQ["Ghi Log: NON_RETRYABLE -> Đẩy thẳng vào DLQ"]
    CheckRes -->|"503 / 504 / Timeout / Mất kết nối"| CheckRetry{"attempt < 3?"}
    CheckRetry -->|"Có"| Wait["Ghi Log: RETRYING -> Chờ backoff (1s, 2s) -> attempt + 1"]
    Wait --> Send
    CheckRetry -->|"Không (đã đủ 3 lần)"| ExhaustedDLQ["Ghi Log: MAX_RETRY_EXCEEDED -> Chuyển vào DLQ"]
```

### 2.3. Sequence Diagram — Lỗi tạm thời phục hồi sau Retry (Kịch bản 5)

```mermaid
sequenceDiagram
    actor Client as Producer / Dashboard
    participant MW as Middleware (:8000)
    participant Fin as Finance Service (:8001 - TRANSIENT_FAIL)

    Client->>MW: POST /api/events (EVT-0005, registration.created)
    MW->>MW: Validate OK -> Route tới Finance & Notification
    MW->>Fin: Attempt 1: POST /api/finance/events
    Fin-->>MW: 503 Service Unavailable (Lỗi tạm thời)
    MW->>MW: Log RETRYING (attempt 1) -> chờ 1s
    MW->>Fin: Attempt 2: POST /api/finance/events
    Fin-->>MW: 503 Service Unavailable (Lỗi tạm thời)
    MW->>MW: Log RETRYING (attempt 2) -> chờ 2s
    MW->>Fin: Attempt 3: POST /api/finance/events
    Fin-->>MW: 200 OK (Phục hồi thành công)
    MW->>MW: Log SUCCESS (attempt 3)
    MW-->>Client: 200 OK (Trả kết quả tổng hợp & số lần retry)
```

---

## 3. Chốt Message & API Contract (Cam kết chung 3 thành viên)

### 3.1. Quy ước chung

| Hạng mục | Quy ước thống nhất |
| :--- | :--- |
| **Giao thức & Định dạng** | HTTP/1.1, `Content-Type: application/json; charset=utf-8` |
| **Cổng chạy Local** | Middleware: `8000` \| Finance: `8001` \| LMS: `8002` \| Notification: `8003` |
| **Định dạng `event_id`** | Chuỗi duy nhất, khuyến nghị dạng `EVT-xxxx` (ví dụ: `EVT-0001`) |
| **Định dạng `timestamp`** | ISO 8601 (ví dụ: `2026-11-28T20:00:00+07:00`) |
| **Cấu hình Retry mặc định** | `MAX_RETRIES = 3` (tối đa 3 lần gửi), độ trễ chờ backoff `1s` sau lần 1, `2s` sau lần 2 |
| **Timeout gọi dịch vụ đích** | `2.0` giây cho mỗi lần gửi tới Finance / LMS / Notification |
| **Trường bắt buộc của sự kiện** | `event_id` (non-empty string), `event_type` (thuộc 3 loại hợp lệ), `timestamp` (string), `payload` (object chứa `student_id`) |

---

### 3.2. Bảng luật định tuyến (`routing_rules.json`)

| Rule ID | `event_type` | Điều kiện nội dung (`payload`) | Đích nhận (`destinations`) | Ý nghĩa nghiệp vụ |
| :---: | :--- | :--- | :--- | :--- |
| `R1` | `registration.created` | `tuition_fee > 0` (mặc định) | `["finance", "notification"]` | Tạo khoản thu học phí & gửi xác nhận đăng ký |
| `R2` | `registration.created` | `tuition_fee == 0` (miễn phí) | `["lms", "notification"]` | Miễn học phí nên mở lớp LMS ngay & gửi thông báo |
| `R3` | `payment.completed` | Mặc định | `["lms", "notification"]` | Kích hoạt khóa học trên LMS & gửi biên lai |
| `R4` | `registration.cancelled` | Mặc định | `["finance", "lms", "notification"]` | Hủy khoản thu, thu hồi quyền LMS & gửi thông báo hủy |
| `R5` | *Không hợp lệ / Thiếu trường* | Sai định dạng | **DLQ** (0 retry) | Đẩy thẳng vào Dead-Letter Queue để điều tra |

---

### 3.3. Cấu trúc JSON của 3 loại sự kiện hợp lệ

#### 1) `registration.created`
```json
{
  "event_id": "EVT-0001",
  "event_type": "registration.created",
  "timestamp": "2026-11-28T20:00:00+07:00",
  "payload": {
    "student_id": "SV0001",
    "student_name": "Nguyễn Văn An",
    "course_code": "IT4010",
    "course_name": "Nhập môn Tích hợp Hệ thống",
    "credits": 3,
    "tuition_fee": 1500000
  }
}
```

#### 2) `payment.completed`
```json
{
  "event_id": "EVT-0002",
  "event_type": "payment.completed",
  "timestamp": "2026-11-28T20:05:00+07:00",
  "payload": {
    "student_id": "SV0001",
    "course_code": "IT4010",
    "amount_paid": 1500000,
    "payment_method": "BANK_TRANSFER",
    "receipt_no": "PT-2026-001"
  }
}
```

#### 3) `registration.cancelled`
```json
{
  "event_id": "EVT-0003",
  "event_type": "registration.cancelled",
  "timestamp": "2026-11-28T20:10:00+07:00",
  "payload": {
    "student_id": "SV0002",
    "course_code": "IT4010",
    "reason": "Sinh viên đổi lịch học phần"
  }
}
```

#### 4) Mẫu thông điệp sai định dạng (Kịch bản 4 — đẩy thẳng DLQ)
```json
{
  "event_id": "EVT-0004",
  "event_type": "unknown.event",
  "payload": {}
}
```
*(Thiếu `timestamp`, thiếu `payload.student_id`, `event_type` không nằm trong 3 loại hợp lệ.)*

---

### 3.4. API Contract — Middleware (`http://localhost:8000`) — TV2

| Method | Endpoint | Chức năng |
| :---: | :--- | :--- |
| `POST` | `/api/events` | Tiếp nhận sự kiện, validate, định tuyến theo bảng luật, thực hiện retry & đẩy DLQ nếu lỗi |
| `GET` | `/api/logs` | Xem lịch sử định tuyến & từng lần thử (hỗ trợ query `?event_id=...&destination=...&status=...`) |
| `GET` | `/api/dlq` | Xem danh sách thông điệp đang nằm trong Dead-Letter Queue |
| `POST` | `/api/dlq/{dlq_id}/replay` | Xử lý lại (re-drive) một thông điệp từ DLQ (cho phép gửi kèm body JSON đã sửa nếu là lỗi định dạng) |
| `GET` | `/api/routing-rules` | Lấy bảng luật định tuyến hiện hành |

- **Response mẫu `POST /api/events` (Khi định tuyến xong — `200 OK`):**
```json
{
  "event_id": "EVT-0001",
  "event_type": "registration.created",
  "rule_matched": "R1",
  "overall_status": "DELIVERED",
  "results": [
    {
      "destination": "finance",
      "status": "SUCCESS",
      "attempts": 1,
      "http_status": 200,
      "error_message": null
    },
    {
      "destination": "notification",
      "status": "SUCCESS",
      "attempts": 1,
      "http_status": 200,
      "error_message": null
    }
  ]
}
```
> Giá trị `overall_status`: `"DELIVERED"` (tất cả đích thành công), `"PARTIAL_DLQ"` (có đích thành công, có đích vào DLQ), `"SENT_TO_DLQ"` (sai định dạng hoặc tất cả đích vào DLQ).
> Khi thông điệp sai định dạng, Middleware trả HTTP `400 Bad Request` kèm `"dlq_id"` để xác nhận thông điệp đã được lưu an toàn vào DLQ (không mất tin).

- **Response mẫu 1 bản ghi trong `GET /api/dlq`:**
```json
{
  "dlq_id": 1,
  "event_id": "EVT-0006",
  "event_type": "registration.created",
  "destination": "finance",
  "reason_type": "MAX_RETRY_EXCEEDED",
  "error_message": "Finance Service trả về HTTP 503 sau 3 lần thử.",
  "attempts": 3,
  "raw_message": { "...": "JSON sự kiện gốc" },
  "status": "PENDING",
  "created_at": "2026-11-28T20:15:00+07:00",
  "replayed_at": null
}
```
> Giá trị `reason_type`: `"INVALID_FORMAT"`, `"NON_RETRYABLE_ERROR"`, `"MAX_RETRY_EXCEEDED"`.
> Giá trị `status`: `"PENDING"` (chờ xử lý), `"REPLAYED_SUCCESS"` (đã replay thành công), `"REPLAY_FAILED"` (replay vẫn thất bại).

---

### 3.5. API Contract — 3 Dịch vụ Đích (`:8001`, `:8002`, `:8003`) — TV1

Cả 3 dịch vụ (`finance`, `lms`, `notification`) dùng chung một khuôn API thống nhất để Middleware gọi qua Adapter cực kỳ gọn:

| Service | Port | Endpoint nhận sự kiện | Xem dữ liệu đã nhận | Cấu hình giả lập lỗi (Fault Mode) |
| :--- | :---: | :--- | :--- | :--- |
| **Finance** | `8001` | `POST /api/finance/events` | `GET /api/finance/records` | `POST /api/finance/fault-mode` |
| **LMS** | `8002` | `POST /api/lms/events` | `GET /api/lms/records` | `POST /api/lms/fault-mode` |
| **Notification** | `8003` | `POST /api/notification/events` | `GET /api/notification/records` | `POST /api/notification/fault-mode` |

- **Request `POST /api/<service>/events`:** Nhận đúng JSON sự kiện chuẩn (kèm header `X-Attempt: 1|2|3` từ Middleware).
  - Thành công (`200 OK`): `{ "service": "finance", "event_id": "EVT-0001", "status": "PROCESSED", "message": "Đã tạo khoản học phí." }`
  - Lỗi tạm thời (`503 Service Unavailable`): `{ "error": "TEMPORARY_UNAVAILABLE", "message": "Dịch vụ tạm quá tải, vui lòng thử lại." }`
- **Request `POST /api/<service>/fault-mode` (công tắc bật lỗi để demo):**
```json
{
  "mode": "TRANSIENT_FAIL",
  "fail_times": 2
}
```
> Các giá trị `mode`:
> - `"NORMAL"`: Xử lý bình thường (`200 OK`).
> - `"TRANSIENT_FAIL"`: Trả `503` cho `fail_times` lần đầu tiên của mỗi `event_id` (mặc định 2 lần), từ lần thứ 3 trả `200 OK`.
> - `"PERSISTENT_FAIL"`: Luôn trả `503` ở mọi lần gọi (dùng để chứng minh vượt ngưỡng 3 retry -> đẩy vào DLQ).

---

### 3.6. Bộ 6 kịch bản kiểm thử dùng chung

| Kịch bản | `event_id` | Cấu hình dịch vụ đích | Kết quả mong đợi |
| :---: | :---: | :--- | :--- |
| **1. Hợp lệ 1** | `EVT-0001` | Tất cả `NORMAL` | `registration.created` (`tuition_fee=1500000`) -> `Finance` + `Notification` đều `SUCCESS` (1 lần thử) |
| **2. Hợp lệ 2** | `EVT-0002` | Tất cả `NORMAL` | `payment.completed` -> `LMS` + `Notification` đều `SUCCESS` (1 lần thử) |
| **3. Hợp lệ 3** | `EVT-0003` | Tất cả `NORMAL` | `registration.cancelled` -> `Finance` + `LMS` + `Notification` đều `SUCCESS` (1 lần thử) |
| **4. Sai định dạng** | `EVT-0004` | Tất cả `NORMAL` | Thiếu trường / `event_type` sai -> `INVALID_FORMAT`, **0 retry**, đẩy thẳng **DLQ** |
| **5. Lỗi tạm thời phục hồi** | `EVT-0005` | Finance bật `TRANSIENT_FAIL` (`fail_times=2`) | Finance fail lần 1 & 2 (`503`), lần 3 `200 OK` -> Log ghi rõ 2 lần `RETRYING` + 1 lần `SUCCESS` |
| **6. Lỗi kéo dài vào DLQ** | `EVT-0006` | Finance bật `PERSISTENT_FAIL` (hoặc tắt `:8001`) | Finance fail đủ 3 lần -> `MAX_RETRY_EXCEEDED` vào **DLQ**; sau đó bật lại `NORMAL` và bấm **Replay** từ DLQ thành công |

---

## 4. Phân công công việc (Nhóm 3 thành viên)

> **Nguyên tắc chung:** Nhờ đã chốt xong **Message & API Contract (Mục 3)**, cả 3 thành viên có thể code **song song** ngay lập tức. Khi bảo vệ, **cả 3 thành viên bắt buộc nắm rõ bảng luật định tuyến, sự khác nhau giữa lỗi tạm thời vs lỗi không thể thử lại và quy trình xử lý tiếp DLQ**.

### Thành viên 1 — 3 Dịch vụ Đích (`Finance`, `LMS`, `Notification`) & Fault Injection
- Xây dựng 3 dịch vụ độc lập trên 3 cổng `8001`, `8002`, `8003`, mỗi dịch vụ lưu lịch sử sự kiện đã nhận riêng.
- Cài đặt công tắc **Fault Mode** (`NORMAL`, `TRANSIENT_FAIL`, `PERSISTENT_FAIL`) để tái hiện chính xác Kịch bản 5 (phục hồi sau retry) và Kịch bản 6 (lỗi kéo dài vào DLQ).
- Chuẩn bị tệp dữ liệu sự kiện giả lập mẫu (`sample_events.json`) đủ 6 kịch bản theo Mục 3.6.
- **Đầu ra:** Thư mục `services/` (`finance_service`, `lms_service`, `notification_service`) + `sample_events.json`.

### Thành viên 2 — Lõi Middleware (`Validator`, `Content-based Router`, `Retry Engine`, `DLQ`)
- Xây dựng ứng dụng Middleware (`:8000`) gồm: Schema Validator, Content-based Message Router đọc từ `routing_rules.json`, Endpoint Adapters và Retry Engine (`max_retries=3`, backoff `1s -> 2s`, `timeout=2s`).
- Phân biệt rõ nhánh lỗi: sai định dạng / `4xx` đẩy thẳng DLQ (0 retry); `503`/`504`/timeout/connection error thực hiện retry tối đa 3 lần rồi mới đẩy DLQ.
- Lưu trữ **Audit Log** và **DLQ** vào SQLite, cung cấp đầy đủ 5 API quản trị theo Mục 3.4 (bao gồm `POST /api/dlq/{dlq_id}/replay`).
- **Đầu ra:** Thư mục `middleware/` + `routing_rules.json` + unit test cho lõi định tuyến/retry/DLQ.

### Thành viên 3 — Dashboard Theo dõi & Producer UI, Kiểm thử 6 Kịch bản & Tổng hợp Báo cáo
- Xây dựng giao diện **Monitor & Producer Dashboard** kết nối tới Middleware (`:8000`) và công tắc Fault Mode của 3 dịch vụ đích:
  - Nút gửi nhanh 6 kịch bản kiểm thử + công tắc bật lỗi tạm thời / lỗi kéo dài cho demo mượt.
  - Bảng **Audit Log** hiển thị trực quan `event_id`, đích nhận, số lần retry, trạng thái màu.
  - Bảng **Dead-Letter Queue (DLQ)** xem nguyên nhân lỗi, payload gốc và nút **Replay (Xử lý lại)**.
- Xây dựng **Postman Collection**, chạy kiểm thử & chụp bằng chứng đủ **6 kịch bản + Replay DLQ**, viết hướng dẫn cài đặt & chạy lại demo.
- Tổng hợp báo cáo (lý thuyết EIP, phân tích lỗi tạm thời vs không thể thử lại, quy trình theo dõi & xử lý tiếp DLQ) và slide thuyết trình.
- **Đầu ra:** Thư mục `dashboard/` + Postman Collection + bằng chứng kiểm thử + báo cáo & slide.

---

## 5. Kế hoạch triển khai & Checklist chốt giữa 3 thành viên

### Xác nhận chốt Contract trước khi code
- [ ] **Thống nhất công nghệ:** Python 3.12 + FastAPI + `httpx` + SQLite + HTML/JS (hoặc nhóm bổ sung RabbitMQ nếu cần).
- [ ] **TV1:** Xác nhận 3 cổng `8001/8002/8003`, endpoint `POST /api/<service>/events` và công tắc `/fault-mode`.
- [ ] **TV2:** Xác nhận cổng `8000`, bảng luật `R1–R5`, retry tối đa 3 lần, 5 API Middleware ở Mục 3.4.
- [ ] **TV3:** Xác nhận giao diện Dashboard gọi đúng 5 API Middleware + kịch bản test `EVT-0001`..`EVT-0006`.

### Checklist nghiệm thu trước khi nộp bài
- [x] Có bảng luật định tuyến (`routing_rules.json`) rõ ràng cho `registration.created`, `payment.completed`, `registration.cancelled`.
- [x] Audit Log ghi đầy đủ `event_id`, đích nhận, số lần thử (`attempt`) và trạng thái xử lý.
- [x] Đã kiểm thử và có bằng chứng đủ **6 kịch bản** (3 hợp lệ, 1 sai định dạng vào thẳng DLQ, 1 lỗi tạm thời phục hồi sau retry, 1 lỗi kéo dài vào DLQ) + minh họa **Replay từ DLQ** (xem `integration/evidence/final-demo/`).
- [ ] Báo cáo giải thích rõ cách theo dõi, phân loại và xử lý tiếp thông điệp tại DLQ.
- [x] Có hướng dẫn cài đặt và chạy lại demo trên máy mới.

---

## 6. Hướng dẫn cài đặt & chạy lại toàn hệ thống (Demo)

### 6.1. Yêu cầu môi trường
- **Python** `>= 3.10` (khuyến nghị `3.12`)
- **Node.js** `^20.19.0` hoặc `>= 22.12.0` (cho giao diện Dashboard Vite 7)
- **Postman** (tùy chọn, để chạy bộ test tự động trong `dashboard/postman/`)

### 6.2. Cài đặt lần đầu (Windows PowerShell)

```powershell
# 1. Tạo môi trường ảo Python dùng chung cho Middleware và 3 dịch vụ đích
cd middleware
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
cd ..

# 2. Cài đặt thư viện cho Dashboard (React + Vite)
cd dashboard
npm install
cd ..
```

### 6.3. Khởi chạy toàn bộ hệ thống (mở 3 cửa sổ PowerShell)

**Terminal 1 — 3 Dịch vụ Đích của TV1 (`Finance :8001`, `LMS :8002`, `Notification :8003`):**
```powershell
cd services
..\middleware\.venv\Scripts\python.exe run_all.py
```

**Terminal 2 — Integration Middleware của TV2 (`:8000`):**
```powershell
cd middleware
.\.venv\Scripts\uvicorn.exe app:app --port 8000 --reload
```

**Terminal 3 — University Integration Hub Dashboard của TV3 (`:5173`):**
```powershell
cd dashboard
npm run dev
```

### 6.4. Truy cập & Kiểm thử nhanh
- **Giao diện Dashboard:** `http://localhost:5173` (vào tab **Test Lab** để chạy trực tiếp 6 kịch bản `TC01`–`TC06`, hoặc tab **Dịch vụ đích** / **Dead-Letter Queue** để bật lỗi & bấm Replay).
- **Swagger API:**
  - Middleware: `http://localhost:8000/docs`
  - Finance: `http://localhost:8001/docs` | LMS: `http://localhost:8002/docs` | Notification: `http://localhost:8003/docs`
- **Postman Collection:** Import `dashboard/postman/University-Integration-Hub.postman_collection.json` và `dashboard/postman/Local.postman_environment.json`.

### 6.4b. Khởi chạy nhanh với bộ port QA (`15173` và `18000`–`18003`) — Khuyến nghị khi port `8001` bị chiếm
Nếu máy cục bộ có tiến trình khác chiếm port `8001` (ví dụ Docker/service nền), dùng bộ port QA để tránh xung đột:

```powershell
# Terminal 1 — Destination Services (18001, 18002, 18003)
$env:FINANCE_PORT="18001"; $env:LMS_PORT="18002"; $env:NOTIFICATION_PORT="18003"
.\services\venv\Scripts\python.exe .\services\run_all.py

# Terminal 2 — Middleware (18000)
$env:FINANCE_SERVICE_URL="http://localhost:18001"
$env:LMS_SERVICE_URL="http://localhost:18002"
$env:NOTIFICATION_SERVICE_URL="http://localhost:18003"
$env:MIDDLEWARE_PORT="18000"
cd middleware; .\.venv\Scripts\python.exe -m uvicorn app:app --host 0.0.0.0 --port 18000

# Terminal 3 — Dashboard (15173) — Lưu ý dùng đúng cờ --port
$env:VITE_MIDDLEWARE_URL="http://localhost:18000"
$env:VITE_FINANCE_URL="http://localhost:18001"
$env:VITE_LMS_URL="http://localhost:18002"
$env:VITE_NOTIFICATION_URL="http://localhost:18003"
cd dashboard; node node_modules\vite\bin\vite.js --port 15173 --strictPort
```
> Truy cập `http://localhost:15173` để chạy demo. Chi tiết xem thêm tại `integration/RUN_GUIDE.md` và kết quả nghiệm thu tại `integration/INTEGRATION_REPORT.md`.

### 6.5. Chạy bộ kiểm thử tự động (Unit & Integration Tests)
```powershell
# Test lõi Middleware (TV2)
cd middleware
.\.venv\Scripts\pytest.exe -v

# Test 3 dịch vụ đích & tích hợp E2E với Middleware (TV1 + TV2)
cd ..\services
..\middleware\.venv\Scripts\pytest.exe -v

# Test giao diện Dashboard (TV3)
cd ..\dashboard
npm test
```
