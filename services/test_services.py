from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

SERVICES_DIR = Path(__file__).resolve().parent
REPO_ROOT = SERVICES_DIR.parent
MIDDLEWARE_DIR = REPO_ROOT / "middleware"

if str(SERVICES_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICES_DIR))

from finance_service.app import app as finance_app
from lms_service.app import app as lms_app
from notification_service.app import app as notification_app


@pytest.fixture(autouse=True)
def isolated_service_dbs(tmp_path, monkeypatch):
    """Dùng DB SQLite tách biệt cho từng test và đặt lại FaultInjector về NORMAL."""
    service_apps = {
        "finance": finance_app,
        "lms": lms_app,
        "notification": notification_app,
    }
    for name, app_instance in service_apps.items():
        db_file = tmp_path / f"{name}.db"
        monkeypatch.setattr(app_instance.state, "db_path", db_file)
        app_instance.state.fault_injector.configure("NORMAL")
    yield


def _load_sample_scenarios() -> dict[str, dict[str, Any]]:
    data = json.loads((SERVICES_DIR / "sample_events.json").read_text(encoding="utf-8"))
    return {item["scenario_id"]: item for item in data["scenarios"]}


def test_sample_events_covers_all_6_required_scenarios():
    data = json.loads((SERVICES_DIR / "sample_events.json").read_text(encoding="utf-8"))
    scenarios = {item["scenario_id"]: item for item in data["scenarios"]}
    for sid in ("1", "2", "3", "4", "5", "6"):
        assert sid in scenarios
        assert scenarios[sid]["event"]["event_id"] == f"EVT-000{sid}"
    assert "7_bonus_r2" in scenarios
    assert scenarios["7_bonus_r2"]["event"]["payload"]["tuition_fee"] == 0


@pytest.mark.parametrize(
    ("app_instance", "service_name", "expected_port"),
    [
        (finance_app, "finance", 8001),
        (lms_app, "lms", 8002),
        (notification_app, "notification", 8003),
    ],
)
def test_cors_health_and_records_probe(app_instance, service_name, expected_port):
    with TestClient(app_instance) as client:
        health = client.get(f"/api/{service_name}/health")
        assert health.status_code == 200
        assert health.json()["service"] == service_name
        assert health.json()["port"] == expected_port
        assert health.json()["status"] == "OK"

        records = client.get(
            f"/api/{service_name}/records",
            headers={"Origin": "http://localhost:5173"},
        )
        assert records.status_code == 200
        assert records.headers.get("access-control-allow-origin") == "*"
        body = records.json()
        assert body["service"] == service_name
        assert body["total"] == 0
        assert body["records"] == []

        preflight = client.options(
            f"/api/{service_name}/fault-mode",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == "*"


def test_finance_transient_fail_and_reset():
    scenarios = _load_sample_scenarios()
    evt5 = scenarios["5"]["event"]

    with TestClient(finance_app) as client:
        mode_res = client.post(
            "/api/finance/fault-mode",
            json={"mode": "TRANSIENT_FAIL", "fail_times": 2},
        )
        assert mode_res.status_code == 200
        assert mode_res.json()["mode"] == "TRANSIENT_FAIL"
        assert mode_res.json()["fail_times"] == 2

        res1 = client.post("/api/finance/events", json=evt5, headers={"X-Attempt": "1"})
        assert res1.status_code == 503
        assert res1.json()["error"] == "TEMPORARY_UNAVAILABLE"

        res2 = client.post("/api/finance/events", json=evt5, headers={"X-Attempt": "2"})
        assert res2.status_code == 503

        # Một event_id khác vẫn phải có bộ đếm lỗi riêng
        other_evt = {**evt5, "event_id": "EVT-OTHER"}
        res_other = client.post("/api/finance/events", json=other_evt, headers={"X-Attempt": "1"})
        assert res_other.status_code == 503

        # Lần thứ 3 của EVT-0005 phải thành công 200 OK
        res3 = client.post("/api/finance/events", json=evt5, headers={"X-Attempt": "3"})
        assert res3.status_code == 200
        assert res3.json()["status"] == "PROCESSED"
        assert res3.json()["idempotent"] is False

        records = client.get("/api/finance/records").json()
        assert records["total"] == 1
        assert records["records"][0]["event_id"] == "EVT-0005"
        assert records["records"][0]["attempt"] == 3

        # Reset sang NORMAL xóa bộ đếm lỗi còn dang dở của EVT-OTHER
        normal_res = client.post("/api/finance/fault-mode", json={"mode": "NORMAL"})
        assert normal_res.status_code == 200
        res_after_reset = client.post("/api/finance/events", json=other_evt)
        assert res_after_reset.status_code == 200


def test_persistent_fail_and_idempotent_replay():
    scenarios = _load_sample_scenarios()
    evt6 = scenarios["6"]["event"]

    with TestClient(finance_app) as client:
        assert client.post("/api/finance/fault-mode", json={"mode": "PERSISTENT_FAIL"}).status_code == 200

        for attempt in range(1, 5):
            res = client.post("/api/finance/events", json=evt6, headers={"X-Attempt": str(attempt)})
            assert res.status_code == 503

        assert client.get("/api/finance/records").json()["total"] == 0

        # Chuyển về NORMAL và replay
        assert client.post("/api/finance/fault-mode", json={"mode": "NORMAL"}).status_code == 200
        replay1 = client.post(
            "/api/finance/events",
            json=evt6,
            headers={"X-Attempt": "1", "X-Replay": "true"},
        )
        assert replay1.status_code == 200
        assert replay1.json()["idempotent"] is False
        assert replay1.json()["is_replay"] is True

        # Gửi trùng lần nữa -> xử lý idempotent, không tạo bản ghi thứ 2
        replay2 = client.post(
            "/api/finance/events",
            json=evt6,
            headers={"X-Attempt": "1", "X-Replay": "true"},
        )
        assert replay2.status_code == 200
        assert replay2.json()["idempotent"] is True

        records = client.get("/api/finance/records").json()
        assert records["total"] == 1
        assert records["records"][0]["replay_count"] == 1


def test_domain_specific_handling_and_400_non_retryable():
    scenarios = _load_sample_scenarios()

    with TestClient(lms_app) as lms_client:
        # Kịch bản R2 miễn học phí
        r2_res = lms_client.post("/api/lms/events", json=scenarios["7_bonus_r2"]["event"])
        assert r2_res.status_code == 200
        assert r2_res.json()["action"] == "ENROLL_FREE_COURSE"

        # Kịch bản thanh toán -> kích hoạt khóa học
        r3_res = lms_client.post("/api/lms/events", json=scenarios["2"]["event"])
        assert r3_res.status_code == 200
        assert r3_res.json()["action"] == "ACTIVATE_COURSE"

        # Kịch bản hủy đăng ký -> thu hồi quyền
        r4_res = lms_client.post("/api/lms/events", json=scenarios["3"]["event"])
        assert r4_res.status_code == 200
        assert r4_res.json()["action"] == "REVOKE_ACCESS"

    with TestClient(notification_app) as notif_client:
        res1 = notif_client.post("/api/notification/events", json=scenarios["1"]["event"])
        assert res1.status_code == 200
        assert res1.json()["action"] == "SEND_REGISTRATION_CONFIRMATION"

        # Thiếu course_code -> 400 Non-retryable
        bad = {
            "event_id": "EVT-BAD-DOMAIN",
            "event_type": "registration.created",
            "timestamp": "2026-12-02T20:00:00+07:00",
            "payload": {"student_id": "SV0001", "tuition_fee": 100000},
        }
        bad_res = notif_client.post("/api/notification/events", json=bad)
        assert bad_res.status_code == 400
        assert bad_res.json()["error"] == "INVALID_BUSINESS_DATA"


def test_end_to_end_with_tv2_middleware_all_scenarios(tmp_path, monkeypatch):
    """Chạy toàn bộ 6 kịch bản + R2 qua Middleware thật kết nối tới 3 dịch vụ TV1 thật."""
    if str(MIDDLEWARE_DIR) not in sys.path:
        sys.path.insert(0, str(MIDDLEWARE_DIR))

    import app as mw_app
    import config as mw_config
    import database as mw_db

    mw_db_path = str(tmp_path / "middleware_e2e.db")
    monkeypatch.setattr(mw_config, "DB_PATH", mw_db_path)
    monkeypatch.setattr(mw_config, "RETRY_BACKOFF_SECONDS", [0.0, 0.0])
    monkeypatch.setattr(mw_config, "MAX_RETRIES", 3)
    mw_db.init_db(mw_db_path)

    transports = {
        8001: httpx.ASGITransport(app=finance_app),
        8002: httpx.ASGITransport(app=lms_app),
        8003: httpx.ASGITransport(app=notification_app),
    }

    class ServiceRoutingTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            port = request.url.port
            if port not in transports:
                raise httpx.ConnectError(f"Unknown service port {port}", request=request)
            return await transports[port].handle_async_request(request)

    routing_transport = ServiceRoutingTransport()
    original_init = httpx.AsyncClient.__init__

    def patched_init(self, *args, **kwargs):
        kwargs["transport"] = routing_transport
        return original_init(self, *args, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "__init__", patched_init)

    scenarios = _load_sample_scenarios()

    with (
        TestClient(mw_app.app) as mw_client,
        TestClient(finance_app) as fin_client,
        TestClient(lms_app) as lms_client,
        TestClient(notification_app) as notif_client,
    ):
        # Kịch bản 1 (R1)
        r1 = mw_client.post("/api/events", json=scenarios["1"]["event"])
        assert r1.status_code == 200
        assert r1.json()["rule_matched"] == "R1"
        assert r1.json()["overall_status"] == "DELIVERED"

        # Kịch bản 2 (R3)
        r2 = mw_client.post("/api/events", json=scenarios["2"]["event"])
        assert r2.status_code == 200
        assert r2.json()["rule_matched"] == "R3"
        assert r2.json()["overall_status"] == "DELIVERED"

        # Kịch bản 3 (R4)
        r3 = mw_client.post("/api/events", json=scenarios["3"]["event"])
        assert r3.status_code == 200
        assert r3.json()["rule_matched"] == "R4"
        assert r3.json()["overall_status"] == "DELIVERED"

        # Kịch bản 4 (R5 - sai định dạng -> 0 retry -> thẳng DLQ)
        r4 = mw_client.post("/api/events", json=scenarios["4"]["event"])
        assert r4.status_code == 400
        assert r4.json()["rule_matched"] == "R5"
        assert r4.json()["error"] == "INVALID_FORMAT"
        dlq4_id = r4.json()["dlq_id"]

        # Replay Kịch bản 4 bằng payload đã sửa
        r4_replay = mw_client.post(
            f"/api/dlq/{dlq4_id}/replay",
            json=scenarios["4"]["replay_corrected_event"],
        )
        assert r4_replay.status_code == 200
        assert r4_replay.json()["status"] == "REPLAYED_SUCCESS"

        # Kịch bản 5 (Finance TRANSIENT_FAIL fail_times=2 -> retry lần 3 thành công)
        assert fin_client.post(
            "/api/finance/fault-mode",
            json={"mode": "TRANSIENT_FAIL", "fail_times": 2},
        ).status_code == 200
        r5 = mw_client.post("/api/events", json=scenarios["5"]["event"])
        assert r5.status_code == 200
        assert r5.json()["overall_status"] == "DELIVERED"
        fin_res5 = next(x for x in r5.json()["results"] if x["destination"] == "finance")
        assert fin_res5["attempts"] == 3
        assert fin_res5["status"] == "SUCCESS"

        # Kịch bản 6 (Finance PERSISTENT_FAIL -> vượt 3 lần vào DLQ -> NORMAL -> Replay)
        assert fin_client.post(
            "/api/finance/fault-mode",
            json={"mode": "PERSISTENT_FAIL"},
        ).status_code == 200
        r6 = mw_client.post("/api/events", json=scenarios["6"]["event"])
        assert r6.status_code == 200
        assert r6.json()["overall_status"] == "PARTIAL_DLQ"
        fin_res6 = next(x for x in r6.json()["results"] if x["destination"] == "finance")
        assert fin_res6["status"] == "FAILED_TO_DLQ"
        assert fin_res6["attempts"] == 3
        dlq6_id = fin_res6["dlq_id"]

        # Khôi phục Finance NORMAL và Replay chỉ riêng Finance
        assert fin_client.post("/api/finance/fault-mode", json={"mode": "NORMAL"}).status_code == 200
        r6_replay = mw_client.post(f"/api/dlq/{dlq6_id}/replay")
        assert r6_replay.status_code == 200
        assert r6_replay.json()["status"] == "REPLAYED_SUCCESS"
        assert r6_replay.json()["replayed_destinations"] == ["finance"]

        # Bonus R2 (tuition_fee == 0 -> lms + notification, không qua finance)
        r7 = mw_client.post("/api/events", json=scenarios["7_bonus_r2"]["event"])
        assert r7.status_code == 200
        assert r7.json()["rule_matched"] == "R2"
        assert {x["destination"] for x in r7.json()["results"]} == {"lms", "notification"}

        # Kiểm tra tổng số bản ghi đã lưu độc lập ở mỗi dịch vụ
        # Finance: EVT-0001, EVT-0003, EVT-0004 (replayed), EVT-0005, EVT-0006 (replayed) -> 5
        assert fin_client.get("/api/finance/records").json()["total"] == 5
        # LMS: EVT-0002, EVT-0003, EVT-0007 -> 3
        assert lms_client.get("/api/lms/records").json()["total"] == 3
        # Notification: EVT-0001, EVT-0002, EVT-0003, EVT-0004 (replayed), EVT-0005, EVT-0006, EVT-0007 -> 7
        assert notif_client.get("/api/notification/records").json()["total"] == 7

