import json
from typing import Any

ALLOWED_EVENT_TYPES = {
    "registration.created",
    "payment.completed",
    "registration.cancelled",
}


class ValidationResult:
    def __init__(
        self,
        *,
        is_valid: bool,
        event: dict[str, Any] | None = None,
        errors: list[str] | None = None,
        event_id: str = "UNKNOWN",
        event_type: str | None = None,
    ) -> None:
        self.is_valid = is_valid
        self.event = event
        self.errors = errors or []
        self.event_id = event_id
        self.event_type = event_type


def validate_raw_bytes(raw_body: bytes) -> ValidationResult:
    """Giải mã raw bytes sang JSON rồi kiểm tra schema để không bỏ sót thông điệp lỗi."""
    try:
        decoded = raw_body.decode("utf-8")
        data = json.loads(decoded)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        return ValidationResult(
            is_valid=False,
            errors=[f"Thông điệp không phải JSON hợp lệ: {exc}"],
        )
    return validate_event_dict(data)


def validate_event_dict(data: Any) -> ValidationResult:
    """Kiểm tra cấu trúc chuẩn và trường bắt buộc theo Message Contract trong README.md."""
    if not isinstance(data, dict):
        return ValidationResult(
            is_valid=False,
            errors=["Thông điệp sự kiện phải là một JSON object."],
        )

    errors: list[str] = []

    raw_event_id = data.get("event_id")
    event_id = raw_event_id.strip() if isinstance(raw_event_id, str) and raw_event_id.strip() else "UNKNOWN"
    if event_id == "UNKNOWN":
        errors.append("Thiếu hoặc sai định dạng trường bắt buộc 'event_id' (phải là chuỗi không rỗng).")

    event_type = data.get("event_type")
    if not isinstance(event_type, str) or event_type not in ALLOWED_EVENT_TYPES:
        errors.append(
            f"Trường 'event_type' không hợp lệ ('{event_type}'). "
            f"Chỉ chấp nhận: {', '.join(sorted(ALLOWED_EVENT_TYPES))}."
        )

    timestamp = data.get("timestamp")
    if not isinstance(timestamp, str) or not timestamp.strip():
        errors.append("Thiếu hoặc sai định dạng trường bắt buộc 'timestamp' (chuỗi ISO 8601).")

    payload = data.get("payload")
    if not isinstance(payload, dict):
        errors.append("Thiếu hoặc sai định dạng trường bắt buộc 'payload' (phải là JSON object).")
    else:
        student_id = payload.get("student_id")
        if not isinstance(student_id, str) or not student_id.strip():
            errors.append("Thiếu trường bắt buộc 'payload.student_id'.")

        if event_type == "registration.created":
            course_code = payload.get("course_code")
            if not isinstance(course_code, str) or not course_code.strip():
                errors.append("Sự kiện 'registration.created' yêu cầu 'payload.course_code'.")
            tuition_fee = payload.get("tuition_fee")
            if isinstance(tuition_fee, bool) or not isinstance(tuition_fee, (int, float)) or tuition_fee < 0:
                errors.append("Sự kiện 'registration.created' yêu cầu 'payload.tuition_fee' là số >= 0.")

        elif event_type == "payment.completed":
            course_code = payload.get("course_code")
            if not isinstance(course_code, str) or not course_code.strip():
                errors.append("Sự kiện 'payment.completed' yêu cầu 'payload.course_code'.")
            amount_paid = payload.get("amount_paid")
            if isinstance(amount_paid, bool) or not isinstance(amount_paid, (int, float)) or amount_paid <= 0:
                errors.append("Sự kiện 'payment.completed' yêu cầu 'payload.amount_paid' là số > 0.")

        elif event_type == "registration.cancelled":
            course_code = payload.get("course_code")
            if not isinstance(course_code, str) or not course_code.strip():
                errors.append("Sự kiện 'registration.cancelled' yêu cầu 'payload.course_code'.")

    if errors:
        return ValidationResult(
            is_valid=False,
            event=data,
            errors=errors,
            event_id=event_id,
            event_type=event_type if isinstance(event_type, str) else None,
        )

    return ValidationResult(
        is_valid=True,
        event=data,
        event_id=event_id,
        event_type=event_type,
    )
