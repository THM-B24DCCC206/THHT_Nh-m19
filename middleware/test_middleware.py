import httpx
import pytest
from fastapi.testclient import TestClient

import app as mw_app
import config
import database


@pytest.fixture(autouse=True)
def isolated_env(tmp_path, monkeypatch):
    """Dùng DB SQLite riêng cho từng test và giảm backoff xuống 0s để test chạy tức thì."""
    test_db = str(tmp_path / "test_middleware.db")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "RETRY_BACKOFF_SECONDS", [0.0, 0.0])
    monkeypatch.setattr(config, "MAX_RETRIES", 3)
    database.init_db(test_db)
    yield


def patch_transport(monkeypatch, handler):
    mock_transport = httpx.MockTransport(handler)
    original_init = httpx.AsyncClient.__init__

    def patched_init(self, *args, **kwargs):
        kwargs["transport"] = mock_transport
        return original_init(self, *args, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "__init__", patched_init)


def make_client() -> TestClient:
    return TestClient(mw_app.app)


EVENT_REG_CREATED = {
    "event_id": "EVT-0001",
    "event_type": "registration.created",
    "timestamp": "2026-11-29T15:00:00+07:00",
    "payload": {
        "student_id": "SV0001",
        "student_name": "Nguyễn Văn An",
        "course_code": "IT4010",
        "course_name": "Nhập môn Tích hợp Hệ thống",
        "credits": 3,
        "tuition_fee": 1500000,
    },
}

EVENT_REG_FREE = {
    "event_id": "EVT-0001B",
    "event_type": "registration.created",
    "timestamp": "2026-11-29T15:01:00+07:00",
    "payload": {
        "student_id": "SV0003",
        "student_name": "Trần Thị Cúc",
        "course_code": "PE1010",
        "tuition_fee": 0,
    },
}

EVENT_PAYMENT_COMPLETED = {
    "event_id": "EVT-0002",
    "event_type": "payment.completed",
    "timestamp": "2026-11-29T15:05:00+07:00",
    "payload": {
        "student_id": "SV0001",
        "course_code": "IT4010",
        "amount_paid": 1500000,
        "payment_method": "BANK_TRANSFER",
        "receipt_no": "PT-2026-001",
    },
}

EVENT_REG_CANCELLED = {
    "event_id": "EVT-0003",
    "event_type": "registration.cancelled",
    "timestamp": "2026-11-29T15:10:00+07:00",
    "payload": {
        "student_id": "SV0002",
        "course_code": "IT4010",
        "reason": "Sinh viên đổi lịch học phần",
    },
}


def test_scenario_1_registration_created_paid_matches_R1(monkeypatch):
    called_urls = []

    def handler(request: httpx.Request) -> httpx.Response:
        called_urls.append(str(request.url))
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    with make_client() as client:
        res = client.post("/api/events", json=EVENT_REG_CREATED)
        assert res.status_code == 200
        body = res.json()
        assert body["rule_matched"] == "R1"
        assert body["overall_status"] == "DELIVERED"
        assert {r["destination"] for r in body["results"]} == {"finance", "notification"}
        assert len(called_urls) == 2

        dlq = client.get("/api/dlq").json()
        assert dlq["total"] == 0


def test_content_based_routing_free_tuition_matches_R2(monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    with make_client() as client:
        res = client.post("/api/events", json=EVENT_REG_FREE)
        assert res.status_code == 200
        body = res.json()
        assert body["rule_matched"] == "R2"
        assert body["overall_status"] == "DELIVERED"
        assert {r["destination"] for r in body["results"]} == {"lms", "notification"}


def test_scenario_2_payment_completed_matches_R3(monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    with make_client() as client:
        res = client.post("/api/events", json=EVENT_PAYMENT_COMPLETED)
        assert res.status_code == 200
        body = res.json()
        assert body["rule_matched"] == "R3"
        assert body["overall_status"] == "DELIVERED"
        assert {r["destination"] for r in body["results"]} == {"lms", "notification"}


def test_scenario_3_registration_cancelled_matches_R4(monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    with make_client() as client:
        res = client.post("/api/events", json=EVENT_REG_CANCELLED)
        assert res.status_code == 200
        body = res.json()
        assert body["rule_matched"] == "R4"
        assert body["overall_status"] == "DELIVERED"
        assert {r["destination"] for r in body["results"]} == {"finance", "lms", "notification"}


def test_scenario_4_malformed_event_goes_straight_to_dlq_without_retry():
    bad_event = {
        "event_id": "EVT-0004",
        "event_type": "unknown.event",
        "payload": {},
    }
    with make_client() as client:
        res = client.post("/api/events", json=bad_event)
        assert res.status_code == 400
        body = res.json()
        assert body["overall_status"] == "SENT_TO_DLQ"
        assert body["error"] == "INVALID_FORMAT"
        assert body["dlq_id"] >= 1

        dlq = client.get("/api/dlq").json()
        assert dlq["total"] == 1
        assert dlq["messages"][0]["reason_type"] == "INVALID_FORMAT"
        assert dlq["messages"][0]["attempts"] == 0

        logs = client.get("/api/logs", params={"event_id": "EVT-0004"}).json()
        assert logs["total"] == 1
        assert logs["logs"][0]["status"] == "INVALID_FORMAT"
        assert logs["logs"][0]["attempt"] == 0


def test_broken_json_syntax_also_captured_in_dlq():
    with make_client() as client:
        res = client.post(
            "/api/events",
            content=b"{broken json!!!",
            headers={"Content-Type": "application/json"},
        )
        assert res.status_code == 400
        body = res.json()
        assert body["error"] == "INVALID_FORMAT"
        dlq = client.get("/api/dlq").json()
        assert dlq["total"] == 1
        assert dlq["messages"][0]["raw_message"] == "{broken json!!!"


def test_non_retryable_400_from_target_skips_retry_and_enters_dlq(monkeypatch):
    finance_calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal finance_calls
        if "/api/finance/events" in str(request.url):
            finance_calls += 1
            return httpx.Response(400, json={"message": "Dữ liệu học phí không hợp lệ"})
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    with make_client() as client:
        res = client.post("/api/events", json=EVENT_REG_CREATED)
        assert res.status_code == 200
        body = res.json()
        assert body["overall_status"] == "PARTIAL_DLQ"
        assert finance_calls == 1  # Không retry với lỗi 4xx

        dlq = client.get("/api/dlq").json()
        assert dlq["total"] == 1
        assert dlq["messages"][0]["reason_type"] == "NON_RETRYABLE_ERROR"
        assert dlq["messages"][0]["attempts"] == 1


def test_scenario_5_transient_error_recovers_on_attempt_3(monkeypatch):
    finance_attempts = []

    def handler(request: httpx.Request) -> httpx.Response:
        if "/api/finance/events" in str(request.url):
            attempt_header = int(request.headers.get("X-Attempt", "1"))
            finance_attempts.append(attempt_header)
            if len(finance_attempts) <= 2:
                return httpx.Response(503, json={"message": "Finance tạm quá tải"})
            return httpx.Response(200, json={"status": "PROCESSED"})
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    evt5 = {**EVENT_REG_CREATED, "event_id": "EVT-0005"}

    with make_client() as client:
        res = client.post("/api/events", json=evt5)
        assert res.status_code == 200
        body = res.json()
        assert body["overall_status"] == "DELIVERED"
        assert finance_attempts == [1, 2, 3]

        finance_res = next(r for r in body["results"] if r["destination"] == "finance")
        assert finance_res["status"] == "SUCCESS"
        assert finance_res["attempts"] == 3

        # Kiểm tra Audit Log ghi đủ 2 RETRYING + 1 SUCCESS cho finance
        logs = client.get("/api/logs", params={"event_id": "EVT-0005", "destination": "finance"}).json()
        statuses = [row["status"] for row in reversed(logs["logs"])]
        assert statuses == ["RETRYING", "RETRYING", "SUCCESS"]

        # Không có tin nào rơi vào DLQ
        assert client.get("/api/dlq").json()["total"] == 0


def test_scenario_6_persistent_error_enters_dlq_and_replay_only_failed_target(monkeypatch):
    state = {"finance_down": True}
    calls_during_replay = []

    def handler(request: httpx.Request) -> httpx.Response:
        is_replay = request.headers.get("X-Replay") == "true"
        if is_replay:
            calls_during_replay.append(str(request.url))

        if "/api/finance/events" in str(request.url):
            if state["finance_down"]:
                return httpx.Response(503, json={"message": "Finance đang bảo trì kéo dài"})
            return httpx.Response(200, json={"status": "PROCESSED"})
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    evt6 = {**EVENT_REG_CREATED, "event_id": "EVT-0006"}

    with make_client() as client:
        # Bước 1: Finance lỗi liên tục -> 3 lần retry thất bại -> vào DLQ; Notification vẫn SUCCESS
        res = client.post("/api/events", json=evt6)
        assert res.status_code == 200
        body = res.json()
        assert body["overall_status"] == "PARTIAL_DLQ"

        dlq_list = client.get("/api/dlq", params={"status": "PENDING"}).json()
        assert dlq_list["total"] == 1
        dlq_item = dlq_list["messages"][0]
        assert dlq_item["event_id"] == "EVT-0006"
        assert dlq_item["destination"] == "finance"
        assert dlq_item["reason_type"] == "MAX_RETRY_EXCEEDED"
        assert dlq_item["attempts"] == 3

        # Bước 2: Khắc phục Finance -> gọi Replay từ DLQ
        state["finance_down"] = False
        replay_res = client.post(f"/api/dlq/{dlq_item['dlq_id']}/replay")
        assert replay_res.status_code == 200
        replay_body = replay_res.json()
        assert replay_body["status"] == "REPLAYED_SUCCESS"
        assert replay_body["replayed_destinations"] == ["finance"]

        # Đảm bảo chỉ gọi lại đúng finance, KHÔNG gửi lặp sang notification
        assert len(calls_during_replay) == 1
        assert "/api/finance/events" in calls_during_replay[0]

        # Kiểm tra bản ghi DLQ đã chuyển sang REPLAYED_SUCCESS
        updated_dlq = client.get("/api/dlq", params={"event_id": "EVT-0006"}).json()
        assert updated_dlq["messages"][0]["status"] == "REPLAYED_SUCCESS"
        assert updated_dlq["messages"][0]["replayed_at"] is not None

        # Gọi Replay lần 2 trên bản ghi đã REPLAYED_SUCCESS -> chặn bằng HTTP 409 Conflict
        dup_replay = client.post(f"/api/dlq/{dlq_item['dlq_id']}/replay")
        assert dup_replay.status_code == 409
        assert dup_replay.json()["error"] == "ALREADY_REPLAYED"
        assert len(calls_during_replay) == 1  # Không gửi lặp lại sang Finance


def test_replay_malformed_dlq_with_corrected_payload(monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"status": "PROCESSED"})

    patch_transport(monkeypatch, handler)
    with make_client() as client:
        bad_res = client.post("/api/events", json={"event_id": "EVT-0004", "event_type": "bad", "payload": {}})
        assert bad_res.status_code == 400
        dlq_id = bad_res.json()["dlq_id"]

        # Người vận hành sửa payload hợp lệ và replay
        fixed_event = {**EVENT_PAYMENT_COMPLETED, "event_id": "EVT-0004"}
        replay_res = client.post(f"/api/dlq/{dlq_id}/replay", json=fixed_event)
        assert replay_res.status_code == 200
        assert replay_res.json()["status"] == "REPLAYED_SUCCESS"
        assert set(replay_res.json()["replayed_destinations"]) == {"lms", "notification"}


def test_routing_rules_and_health_endpoints():
    with make_client() as client:
        rules = client.get("/api/routing-rules")
        assert rules.status_code == 200
        assert len(rules.json()["rules"]) == 4

        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "OK"
