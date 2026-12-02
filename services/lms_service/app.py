from __future__ import annotations

import logging
import sys
from pathlib import Path
from typing import Any

SERVICES_DIR = Path(__file__).resolve().parent.parent
if str(SERVICES_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICES_DIR))

from common.config import get_service_runtime_config
from common.service_factory import (
    DomainOutcome,
    DomainValidationError,
    create_service_app,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

SERVICE_DIR = Path(__file__).resolve().parent
HOST, PORT, DB_PATH = get_service_runtime_config(
    env_prefix="LMS",
    default_host="0.0.0.0",
    default_port=8002,
    default_db_path=SERVICE_DIR / "lms.db",
)


def handle_lms_event(event: dict[str, Any]) -> DomainOutcome:
    event_type = event["event_type"]
    payload = event["payload"]
    student_id = payload["student_id"]
    course_code = payload.get("course_code")

    if not isinstance(course_code, str) or not course_code.strip():
        raise DomainValidationError("LMS yêu cầu trường 'payload.course_code'.")

    if event_type == "registration.created":
        tuition_fee = payload.get("tuition_fee", 0)
        if isinstance(tuition_fee, bool) or not isinstance(tuition_fee, (int, float)) or tuition_fee < 0:
            raise DomainValidationError("LMS yêu cầu 'payload.tuition_fee' là số >= 0.")

        if tuition_fee == 0:
            return DomainOutcome(
                action="ENROLL_FREE_COURSE",
                domain_status="ACTIVE",
                message="Đã mở khóa học miễn phí trên LMS.",
                domain_data={
                    "student_id": student_id,
                    "student_name": payload.get("student_name"),
                    "course_code": course_code,
                    "course_name": payload.get("course_name"),
                    "enrollment_mode": "FREE",
                },
            )
        return DomainOutcome(
            action="CREATE_PENDING_ENROLLMENT",
            domain_status="PENDING_PAYMENT",
            message="Đã ghi nhận đăng ký khóa học trên LMS (chờ thanh toán).",
            domain_data={
                "student_id": student_id,
                "student_name": payload.get("student_name"),
                "course_code": course_code,
                "course_name": payload.get("course_name"),
                "enrollment_mode": "PAID",
            },
        )

    if event_type == "payment.completed":
        amount_paid = payload.get("amount_paid")
        if isinstance(amount_paid, bool) or not isinstance(amount_paid, (int, float)) or amount_paid <= 0:
            raise DomainValidationError("LMS yêu cầu 'payload.amount_paid' là số > 0 để kích hoạt khóa học.")
        return DomainOutcome(
            action="ACTIVATE_COURSE",
            domain_status="ACTIVE",
            message="Đã kích hoạt khóa học trên LMS.",
            domain_data={
                "student_id": student_id,
                "course_code": course_code,
                "amount_paid": amount_paid,
                "payment_method": payload.get("payment_method"),
                "receipt_no": payload.get("receipt_no"),
            },
        )

    if event_type == "registration.cancelled":
        return DomainOutcome(
            action="REVOKE_ACCESS",
            domain_status="REVOKED",
            message="Đã thu hồi quyền truy cập khóa học trên LMS.",
            domain_data={
                "student_id": student_id,
                "course_code": course_code,
                "reason": payload.get("reason"),
            },
        )

    raise DomainValidationError(f"LMS không hỗ trợ event_type '{event_type}'.")


app = create_service_app(
    service_name="lms",
    title="LMS Destination Service (Port 8002)",
    description="Dịch vụ LMS độc lập quản lý kích hoạt/thu hồi quyền học phần và hỗ trợ giả lập lỗi.",
    port=PORT,
    default_db_path=DB_PATH,
    event_handler=handle_lms_event,
)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT)

