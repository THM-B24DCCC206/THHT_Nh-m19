from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

SERVICES_DIR = Path(__file__).resolve().parent

SERVICES = [
    {
        "name": "Finance Service",
        "module": "finance_service.app:app",
        "host": os.getenv("FINANCE_HOST", os.getenv("SERVICES_HOST", "0.0.0.0")),
        "port": os.getenv("FINANCE_PORT", "8001"),
    },
    {
        "name": "LMS Service",
        "module": "lms_service.app:app",
        "host": os.getenv("LMS_HOST", os.getenv("SERVICES_HOST", "0.0.0.0")),
        "port": os.getenv("LMS_PORT", "8002"),
    },
    {
        "name": "Notification Service",
        "module": "notification_service.app:app",
        "host": os.getenv("NOTIFICATION_HOST", os.getenv("SERVICES_HOST", "0.0.0.0")),
        "port": os.getenv("NOTIFICATION_PORT", "8003"),
    },
]


def _terminate_all(processes: list[tuple[str, subprocess.Popen[bytes]]]) -> None:
    for _, proc in processes:
        if proc.poll() is None:
            proc.terminate()
    deadline = time.monotonic() + 5.0
    for _, proc in processes:
        if proc.poll() is None:
            remaining = max(0.1, deadline - time.monotonic())
            try:
                proc.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                proc.kill()


def main() -> int:
    processes: list[tuple[str, subprocess.Popen[bytes]]] = []

    def _handle_signal(_signum: int, _frame: object) -> None:
        print("\nĐang dừng cả 3 dịch vụ đích...")
        _terminate_all(processes)
        raise SystemExit(0)

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    print("Khởi chạy 3 dịch vụ đích độc lập (TV1):")
    try:
        for svc in SERVICES:
            cmd = [
                sys.executable,
                "-m",
                "uvicorn",
                svc["module"],
                "--host",
                svc["host"],
                "--port",
                str(svc["port"]),
            ]
            proc = subprocess.Popen(cmd, cwd=str(SERVICES_DIR))
            processes.append((svc["name"], proc))
            print(f"  - {svc['name']}: http://localhost:{svc['port']} (PID {proc.pid})")

        while True:
            for name, proc in processes:
                code = proc.poll()
                if code is not None:
                    print(f"\n[CẢNH BÁO] {name} đã dừng đột ngột (exit code={code}). Đang tắt các dịch vụ còn lại...")
                    _terminate_all(processes)
                    return code if code != 0 else 1
            time.sleep(0.5)
    except SystemExit as exc:
        return int(exc.code or 0)
    finally:
        _terminate_all(processes)


if __name__ == "__main__":
    raise SystemExit(main())

