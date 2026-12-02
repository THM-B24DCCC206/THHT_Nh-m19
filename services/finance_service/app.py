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
    env_prefix="FINANCE",
    default_host="0.0.0.0",
    default_port=8001,
    default_db_path=SERVICE_DIR / "finance.db",
)


def handle_finance_event(event: dict[str, Any]) -> DomainOutcome:
    event_type = event["event_type"]
    payload = event["payload"]
    student_id = payload["student_id"]
    course_code = payload.get("course_code")

    if not isinstance(course_code, str) or not course_code.strip():
        raise DomainValidationError("Finance yêu cầu trường 'payload.course_code'.")

    if event_type == "registration.created":
        tuition_fee = payload.get("tuition_fee")
        if isinstance(tuition_fee, bool) or not isinstance(tuition_fee, (int, float)) or tuition_fee < 0:
            raise DomainValidationError("Finance yêu cầu 'payload.tuition_fee' là số >= 0.")

        if tuition_fee > 0:
            return DomainOutcome(
                action="CREATE_TUITION_FEE",
                domain_status="UNPAID",
                message="Đã tạo khoản học phí.",
                domain_data={
                    "student_id": student_id,
                    "student_name": payload.get("student_name"),
                    "course_code": course_code,
                    "course_name": payload.get("course_name"),
                    "credits": payload.get("credits"),
                    "amount_due": tuition_fee,
                    "currency": "VND",
                },
            )
        return DomainOutcome(
            action="SKIP_ZERO_TUITION",
            domain_status="WAIVED",
            message="Học phần miễn học phí, không phát sinh công nợ.",
            domain_data={
                "student_id": student_id,
                "course_code": course_code,
                "amount_due": 0,
                "currency": "VND",
            },
        )

    if event_type == "registration.cancelled":
        return DomainOutcome(
            action="CANCEL_TUITION_FEE",
            domain_status="CANCELLED",
            message="Đã hủy khoản thu học phí.",
            domain_data={
                "student_id": student_id,
                "course_code": course_code,
                "reason": payload.get("reason"),
            },
        )

    if event_type == "payment.completed":
        amount_paid = payload.get("amount_paid")
        if isinstance(amount_paid, bool) or not isinstance(amount_paid, (int, float)) or amount_paid <= 0:
            raise DomainValidationError("Finance yêu cầu 'payload.amount_paid' là số > 0.")
        return DomainOutcome(
            action="RECORD_PAYMENT",
            domain_status="PAID",
            message="Đã ghi nhận thanh toán học phí.",
            domain_data={
                "student_id": student_id,
                "course_code": course_code,
                "amount_paid": amount_paid,
                "payment_method": payload.get("payment_method"),
                "receipt_no": payload.get("receipt_no"),
                "currency": "VND",
            },
        )

    raise DomainValidationError(f"Finance không hỗ trợ event_type '{event_type}'.")


app = create_service_app(
    service_name="finance",
    title="Finance Destination Service (Port 8001)",
    description="Dịch vụ Tài chính độc lập tiếp nhận khoản thu/hủy học phí và hỗ trợ giả lập lỗi.",
    port=PORT,
    default_db_path=DB_PATH,
    event_handler=handle_finance_event,
)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT)

