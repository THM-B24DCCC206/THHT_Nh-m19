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
    env_prefix="NOTIFICATION",
    default_host="0.0.0.0",
    default_port=8003,
    default_db_path=SERVICE_DIR / "notification.db",
)


def handle_notification_event(event: dict[str, Any]) -> DomainOutcome:
    event_type = event["event_type"]
    payload = event["payload"]
    student_id = payload["student_id"]
    course_code = payload.get("course_code")

    if not isinstance(course_code, str) or not course_code.strip():
        raise DomainValidationError("Notification yêu cầu trường 'payload.course_code'.")

    if event_type == "registration.created":
        tuition_fee = payload.get("tuition_fee", 0)
        if isinstance(tuition_fee, bool) or not isinstance(tuition_fee, (int, float)) or tuition_fee < 0:
            raise DomainValidationError("Notification yêu cầu 'payload.tuition_fee' là số >= 0.")

        if tuition_fee > 0:
            notice_body = (
                f"Xác nhận đăng ký học phần {course_code}. "
                f"Vui lòng hoàn tất học phí {tuition_fee:,.0f} VND."
            )
            action = "SEND_REGISTRATION_CONFIRMATION"
        else:
            notice_body = (
                f"Xác nhận đăng ký học phần miễn phí {course_code}. "
                "Khóa học đã được mở trực tiếp trên LMS."
            )
            action = "SEND_FREE_REGISTRATION_CONFIRMATION"

        return DomainOutcome(
            action=action,
            domain_status="SENT",
            message="Đã gửi thông báo xác nhận đăng ký học phần.",
            domain_data={
                "recipient": student_id,
                "student_name": payload.get("student_name"),
                "channel": "EMAIL_AND_PORTAL",
                "subject": f"[{course_code}] Xác nhận đăng ký học phần",
                "content": notice_body,
            },
        )

    if event_type == "payment.completed":
        amount_paid = payload.get("amount_paid")
        if isinstance(amount_paid, bool) or not isinstance(amount_paid, (int, float)) or amount_paid <= 0:
            raise DomainValidationError("Notification yêu cầu 'payload.amount_paid' là số > 0.")
        receipt_no = payload.get("receipt_no") or "N/A"
        return DomainOutcome(
            action="SEND_PAYMENT_RECEIPT",
            domain_status="SENT",
            message="Đã gửi biên lai thanh toán học phí.",
            domain_data={
                "recipient": student_id,
                "channel": "EMAIL_AND_PORTAL",
                "receipt_no": receipt_no,
                "subject": f"[{course_code}] Biên lai thanh toán {receipt_no}",
                "content": (
                    f"Đã nhận thanh toán {amount_paid:,.0f} VND cho học phần {course_code} "
                    f"(Biên lai: {receipt_no})."
                ),
            },
        )

    if event_type == "registration.cancelled":
        reason = payload.get("reason") or "Theo yêu cầu sinh viên"
        return DomainOutcome(
            action="SEND_CANCELLATION_NOTICE",
            domain_status="SENT",
            message="Đã gửi thông báo hủy đăng ký học phần.",
            domain_data={
                "recipient": student_id,
                "channel": "EMAIL_AND_PORTAL",
                "subject": f"[{course_code}] Thông báo hủy đăng ký học phần",
                "content": f"Đăng ký học phần {course_code} đã được hủy. Lý do: {reason}.",
            },
        )

    raise DomainValidationError(f"Notification không hỗ trợ event_type '{event_type}'.")


app = create_service_app(
    service_name="notification",
    title="Notification Destination Service (Port 8003)",
    description="Dịch vụ Thông báo độc lập gửi xác nhận đăng ký, biên lai và hủy đăng ký.",
    port=PORT,
    default_db_path=DB_PATH,
    event_handler=handle_notification_event,
)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT)

