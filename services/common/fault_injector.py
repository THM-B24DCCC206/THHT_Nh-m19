from __future__ import annotations

import threading
from typing import Any

ALLOWED_FAULT_MODES = ("NORMAL", "TRANSIENT_FAIL", "PERSISTENT_FAIL")


class FaultInjector:
    """Quản lý trạng thái giả lập lỗi (Fault Injection) cho từng dịch vụ đích."""

    def __init__(self, default_fail_times: int = 2) -> None:
        self._lock = threading.Lock()
        self._mode: str = "NORMAL"
        self._fail_times: int = max(1, default_fail_times)
        self._failure_counts: dict[str, int] = {}

    def configure(self, mode: str, fail_times: int | None = None) -> dict[str, Any]:
        if mode not in ALLOWED_FAULT_MODES:
            raise ValueError(
                f"Chế độ lỗi '{mode}' không hợp lệ. Chỉ chấp nhận: {', '.join(ALLOWED_FAULT_MODES)}."
            )

        with self._lock:
            self._mode = mode
            if fail_times is not None:
                if fail_times < 1:
                    raise ValueError("'fail_times' phải là số nguyên >= 1.")
                self._fail_times = int(fail_times)
            elif mode == "TRANSIENT_FAIL":
                self._fail_times = 2

            # Đặt lại bộ đếm mỗi khi đổi hoặc cấu hình lại mode để các lần test/replay sau chạy sạch.
            self._failure_counts.clear()
            return self._snapshot_unlocked()

    def evaluate(self, event_id: str) -> dict[str, Any] | None:
        """
        Kiểm tra xem yêu cầu đối với `event_id` có cần giả lập lỗi 503 hay không.
        Trả về None nếu dịch vụ xử lý bình thường; ngược lại trả về thông tin lỗi 503.
        """
        with self._lock:
            if self._mode == "NORMAL":
                return None

            if self._mode == "PERSISTENT_FAIL":
                return {
                    "status_code": 503,
                    "error": "TEMPORARY_UNAVAILABLE",
                    "message": "Dịch vụ tạm quá tải, vui lòng thử lại. (PERSISTENT_FAIL)",
                    "mode": self._mode,
                }

            current_failures = self._failure_counts.get(event_id, 0)
            if current_failures < self._fail_times:
                next_failure = current_failures + 1
                self._failure_counts[event_id] = next_failure
                return {
                    "status_code": 503,
                    "error": "TEMPORARY_UNAVAILABLE",
                    "message": (
                        "Dịch vụ tạm quá tải, vui lòng thử lại. "
                        f"(TRANSIENT_FAIL {next_failure}/{self._fail_times})"
                    ),
                    "mode": self._mode,
                    "failed_attempt": next_failure,
                    "fail_times": self._fail_times,
                }

            return None

    def status(self) -> dict[str, Any]:
        with self._lock:
            return self._snapshot_unlocked()

    def _snapshot_unlocked(self) -> dict[str, Any]:
        return {
            "mode": self._mode,
            "fail_times": self._fail_times,
            "active_failures": dict(self._failure_counts),
        }

