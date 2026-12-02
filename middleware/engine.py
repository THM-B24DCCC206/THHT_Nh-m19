import asyncio
import logging
import time
from typing import Any

import httpx

import config
import database
import router
import validator

logger = logging.getLogger("integration-middleware")


def _extract_error_message(response: httpx.Response, fallback: str) -> str:
    try:
        data = response.json()
        if isinstance(data, dict):
            return str(data.get("message") or data.get("detail") or data.get("error") or fallback)
    except ValueError:
        pass
    return fallback


async def deliver_to_destination(
    client: httpx.AsyncClient,
    *,
    event: dict[str, Any],
    destination: str,
    rule_id: str | None,
    is_replay: bool = False,
    record_dlq_on_failure: bool = True,
) -> dict[str, Any]:
    """
    Endpoint Adapter + Retry Engine:
    - 2xx: Thành công -> ghi Audit Log SUCCESS.
    - 4xx: Lỗi không thể phục hồi bằng thử lại -> ghi NON_RETRYABLE, đẩy thẳng DLQ (0 retry thêm).
    - 5xx / Timeout / ConnectError: Lỗi tạm thời -> Retry tối đa MAX_RETRIES lần kèm backoff.
      Nếu hết ngưỡng vẫn lỗi -> ghi MAX_RETRY_EXCEEDED và chuyển vào DLQ.
    """
    url = config.DESTINATION_ENDPOINTS.get(destination)
    event_id = event["event_id"]
    event_type = event["event_type"]

    if not url:
        err_msg = f"Không tìm thấy cấu hình Endpoint Adapter cho đích '{destination}'."
        database.insert_audit_log(
            event_id=event_id,
            event_type=event_type,
            rule_id=rule_id,
            destination=destination,
            attempt=0,
            status="NON_RETRYABLE",
            http_status=None,
            error_message=err_msg,
            latency_ms=0.0,
            is_replay=is_replay,
        )
        dlq_id = None
        if record_dlq_on_failure:
            dlq_id = database.insert_dlq_message(
                event_id=event_id,
                event_type=event_type,
                destination=destination,
                reason_type="NON_RETRYABLE_ERROR",
                error_message=err_msg,
                attempts=0,
                raw_message=event,
            )
        return {
            "destination": destination,
            "status": "FAILED_TO_DLQ",
            "reason_type": "NON_RETRYABLE_ERROR",
            "attempts": 0,
            "http_status": None,
            "error_message": err_msg,
            "dlq_id": dlq_id,
        }

    max_retries = max(1, config.MAX_RETRIES)
    last_http_status: int | None = None
    last_error = "Lỗi không xác định."

    for attempt in range(1, max_retries + 1):
        start = time.perf_counter()
        headers = {
            "X-Attempt": str(attempt),
            "X-Event-Id": event_id,
            "X-Replay": "true" if is_replay else "false",
        }
        try:
            response = await client.post(url, json=event, headers=headers)
            latency_ms = round((time.perf_counter() - start) * 1000, 1)
            last_http_status = response.status_code

            if 200 <= response.status_code < 300:
                logger.info(
                    "DELIVERED | event=%s dest=%s attempt=%d/%d HTTP=%d (%.1f ms)",
                    event_id,
                    destination,
                    attempt,
                    max_retries,
                    response.status_code,
                    latency_ms,
                )
                database.insert_audit_log(
                    event_id=event_id,
                    event_type=event_type,
                    rule_id=rule_id,
                    destination=destination,
                    attempt=attempt,
                    status="SUCCESS",
                    http_status=response.status_code,
                    error_message=None,
                    latency_ms=latency_ms,
                    is_replay=is_replay,
                )
                return {
                    "destination": destination,
                    "status": "SUCCESS",
                    "attempts": attempt,
                    "http_status": response.status_code,
                    "error_message": None,
                    "dlq_id": None,
                }

            # Lỗi 4xx phía dịch vụ đích: không thể tự phục hồi bằng retry -> đẩy thẳng DLQ
            if 400 <= response.status_code < 500:
                last_error = _extract_error_message(
                    response,
                    f"{destination} từ chối thông điệp với HTTP {response.status_code}.",
                )
                logger.warning(
                    "NON_RETRYABLE | event=%s dest=%s HTTP=%d msg=%s",
                    event_id,
                    destination,
                    response.status_code,
                    last_error,
                )
                database.insert_audit_log(
                    event_id=event_id,
                    event_type=event_type,
                    rule_id=rule_id,
                    destination=destination,
                    attempt=attempt,
                    status="NON_RETRYABLE",
                    http_status=response.status_code,
                    error_message=last_error,
                    latency_ms=latency_ms,
                    is_replay=is_replay,
                )
                dlq_id = None
                if record_dlq_on_failure:
                    dlq_id = database.insert_dlq_message(
                        event_id=event_id,
                        event_type=event_type,
                        destination=destination,
                        reason_type="NON_RETRYABLE_ERROR",
                        error_message=last_error,
                        attempts=attempt,
                        raw_message=event,
                    )
                return {
                    "destination": destination,
                    "status": "FAILED_TO_DLQ",
                    "reason_type": "NON_RETRYABLE_ERROR",
                    "attempts": attempt,
                    "http_status": response.status_code,
                    "error_message": last_error,
                    "dlq_id": dlq_id,
                }

            # Lỗi 5xx (503/504/500): coi là lỗi tạm thời có thể thử lại
            last_error = _extract_error_message(
                response,
                f"{destination} trả về lỗi tạm thời HTTP {response.status_code}.",
            )

        except httpx.TimeoutException:
            latency_ms = round((time.perf_counter() - start) * 1000, 1)
            last_http_status = 504
            last_error = (
                f"{destination} quá thời gian phản hồi (> {config.REQUEST_TIMEOUT:.1f}s)."
            )

        except httpx.RequestError as exc:
            latency_ms = round((time.perf_counter() - start) * 1000, 1)
            last_http_status = 503
            last_error = (
                f"Không thể kết nối tới {destination} ({exc.__class__.__name__})."
            )

        # Xử lý nhánh lỗi tạm thời
        if attempt < max_retries:
            backoff_idx = min(attempt - 1, len(config.RETRY_BACKOFF_SECONDS) - 1)
            delay = config.RETRY_BACKOFF_SECONDS[backoff_idx]
            logger.warning(
                "RETRYING | event=%s dest=%s attempt=%d/%d next_delay=%.2fs err=%s",
                event_id,
                destination,
                attempt,
                max_retries,
                delay,
                last_error,
            )
            database.insert_audit_log(
                event_id=event_id,
                event_type=event_type,
                rule_id=rule_id,
                destination=destination,
                attempt=attempt,
                status="RETRYING",
                http_status=last_http_status,
                error_message=last_error,
                latency_ms=latency_ms,
                is_replay=is_replay,
            )
            if delay > 0:
                await asyncio.sleep(delay)
        else:
            final_error = f"{last_error} (đã vượt ngưỡng {max_retries} lần thử)."
            logger.error(
                "MAX_RETRY_EXCEEDED -> DLQ | event=%s dest=%s attempts=%d err=%s",
                event_id,
                destination,
                attempt,
                final_error,
            )
            database.insert_audit_log(
                event_id=event_id,
                event_type=event_type,
                rule_id=rule_id,
                destination=destination,
                attempt=attempt,
                status="MAX_RETRY_EXCEEDED",
                http_status=last_http_status,
                error_message=final_error,
                latency_ms=latency_ms,
                is_replay=is_replay,
            )
            dlq_id = None
            if record_dlq_on_failure:
                dlq_id = database.insert_dlq_message(
                    event_id=event_id,
                    event_type=event_type,
                    destination=destination,
                    reason_type="MAX_RETRY_EXCEEDED",
                    error_message=final_error,
                    attempts=attempt,
                    raw_message=event,
                )
            return {
                "destination": destination,
                "status": "FAILED_TO_DLQ",
                "reason_type": "MAX_RETRY_EXCEEDED",
                "attempts": attempt,
                "http_status": last_http_status,
                "error_message": final_error,
                "dlq_id": dlq_id,
            }

    # Không bao giờ chạy tới đây nhưng giữ return dự phòng cho type checker
    return {
        "destination": destination,
        "status": "FAILED_TO_DLQ",
        "attempts": max_retries,
        "http_status": last_http_status,
        "error_message": last_error,
        "dlq_id": None,
    }


async def process_incoming_event(raw_body: bytes) -> tuple[int, dict[str, Any]]:
    """
    Luồng tổng thể khi nhận sự kiện mới tại POST /api/events:
    1. Validate cấu trúc (sai định dạng -> 0 retry -> thẳng DLQ -> trả HTTP 400).
    2. Match Content-based Routing Rule.
    3. Gửi song song tới các đích độc lập qua Retry Engine.
    """
    val = validator.validate_raw_bytes(raw_body)
    if not val.is_valid:
        raw_content: Any = val.event if val.event is not None else raw_body.decode("utf-8", errors="replace")
        error_summary = "; ".join(val.errors)
        logger.warning("INVALID_FORMAT -> DLQ | event=%s err=%s", val.event_id, error_summary)

        database.insert_audit_log(
            event_id=val.event_id,
            event_type=val.event_type,
            rule_id="R5",
            destination="dlq",
            attempt=0,
            status="INVALID_FORMAT",
            http_status=400,
            error_message=error_summary,
            latency_ms=0.0,
            is_replay=False,
        )
        dlq_id = database.insert_dlq_message(
            event_id=val.event_id,
            event_type=val.event_type,
            destination="dlq",
            reason_type="INVALID_FORMAT",
            error_message=error_summary,
            attempts=0,
            raw_message=raw_content,
        )
        return 400, {
            "event_id": val.event_id,
            "event_type": val.event_type,
            "rule_matched": "R5",
            "overall_status": "SENT_TO_DLQ",
            "error": "INVALID_FORMAT",
            "message": error_summary,
            "dlq_id": dlq_id,
            "results": [],
        }

    assert val.event is not None
    event = val.event
    matched_rule = router.match_routing_rule(event)
    if not matched_rule:
        err_msg = f"Không có luật định tuyến nào khớp với sự kiện '{event['event_type']}'."
        database.insert_audit_log(
            event_id=val.event_id,
            event_type=val.event_type,
            rule_id=None,
            destination="dlq",
            attempt=0,
            status="NON_RETRYABLE",
            http_status=400,
            error_message=err_msg,
            latency_ms=0.0,
        )
        dlq_id = database.insert_dlq_message(
            event_id=val.event_id,
            event_type=val.event_type,
            destination="dlq",
            reason_type="NON_RETRYABLE_ERROR",
            error_message=err_msg,
            attempts=0,
            raw_message=event,
        )
        return 400, {
            "event_id": val.event_id,
            "event_type": val.event_type,
            "rule_matched": None,
            "overall_status": "SENT_TO_DLQ",
            "error": "NO_ROUTING_RULE_MATCHED",
            "message": err_msg,
            "dlq_id": dlq_id,
            "results": [],
        }

    rule_id = matched_rule["rule_id"]
    destinations: list[str] = matched_rule["destinations"]

    async with httpx.AsyncClient(timeout=config.REQUEST_TIMEOUT) as client:
        results = await asyncio.gather(
            *[
                deliver_to_destination(
                    client,
                    event=event,
                    destination=dest,
                    rule_id=rule_id,
                    is_replay=False,
                    record_dlq_on_failure=True,
                )
                for dest in destinations
            ]
        )

    success_count = sum(1 for r in results if r["status"] == "SUCCESS")
    if success_count == len(results):
        overall_status = "DELIVERED"
    elif success_count > 0:
        overall_status = "PARTIAL_DLQ"
    else:
        overall_status = "SENT_TO_DLQ"

    return 200, {
        "event_id": val.event_id,
        "event_type": val.event_type,
        "rule_matched": rule_id,
        "overall_status": overall_status,
        "results": results,
    }


async def replay_dlq_entry(
    dlq_id: int,
    override_event: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    """
    Xử lý lại (Re-drive) một thông điệp từ DLQ:
    - Nếu là lỗi gửi tới 1 đích cụ thể (MAX_RETRY_EXCEEDED / NON_RETRYABLE_ERROR):
      chỉ gửi lại ĐÚNG đích bị lỗi để tránh gửi trùng tới các đích đã thành công trước đó.
    - Nếu là lỗi sai định dạng (INVALID_FORMAT):
      validate lại (bằng override_event nếu người vận hành đã sửa) rồi định tuyến đủ các đích.
    """
    entry = database.get_dlq_message(dlq_id)
    if not entry:
        return 404, {
            "error": "DLQ_NOT_FOUND",
            "message": f"Không tìm thấy bản ghi DLQ với dlq_id={dlq_id}.",
        }

    if entry["status"] == "REPLAYED_SUCCESS":
        return 409, {
            "error": "ALREADY_REPLAYED",
            "message": f"Bản ghi DLQ #{dlq_id} đã được replay thành công trước đó (REPLAYED_SUCCESS).",
        }

    candidate = override_event if override_event is not None else entry["raw_message"]
    val = validator.validate_event_dict(candidate)
    if not val.is_valid:
        err_msg = "; ".join(val.errors)
        database.update_dlq_replay_result(
            dlq_id=dlq_id,
            status="REPLAY_FAILED",
            error_message=f"Replay thất bại do thông điệp vẫn sai định dạng: {err_msg}",
        )
        return 400, {
            "dlq_id": dlq_id,
            "status": "REPLAY_FAILED",
            "error": "INVALID_FORMAT",
            "message": err_msg,
        }

    assert val.event is not None
    event = val.event
    matched_rule = router.match_routing_rule(event)
    rule_id = matched_rule["rule_id"] if matched_rule else None

    # Nếu bản ghi DLQ thuộc đích cụ thể -> chỉ gửi lại đích đó (tránh lặp sang đích khác)
    if entry["destination"] in config.DESTINATION_ENDPOINTS:
        target_destinations = [entry["destination"]]
    else:
        if not matched_rule:
            err_msg = f"Không có luật định tuyến khớp cho '{event['event_type']}'."
            database.update_dlq_replay_result(
                dlq_id=dlq_id,
                status="REPLAY_FAILED",
                error_message=err_msg,
            )
            return 400, {
                "dlq_id": dlq_id,
                "status": "REPLAY_FAILED",
                "message": err_msg,
            }
        target_destinations = matched_rule["destinations"]

    async with httpx.AsyncClient(timeout=config.REQUEST_TIMEOUT) as client:
        results = await asyncio.gather(
            *[
                deliver_to_destination(
                    client,
                    event=event,
                    destination=dest,
                    rule_id=rule_id,
                    is_replay=True,
                    record_dlq_on_failure=False,
                )
                for dest in target_destinations
            ]
        )

    all_ok = all(r["status"] == "SUCCESS" for r in results)
    if all_ok:
        database.update_dlq_replay_result(
            dlq_id=dlq_id,
            status="REPLAYED_SUCCESS",
            raw_message=event,
        )
        return 200, {
            "dlq_id": dlq_id,
            "event_id": event["event_id"],
            "status": "REPLAYED_SUCCESS",
            "replayed_destinations": target_destinations,
            "results": results,
        }

    failed_reasons = "; ".join(
        f"{r['destination']}: {r['error_message']}"
        for r in results
        if r["status"] != "SUCCESS"
    )
    database.update_dlq_replay_result(
        dlq_id=dlq_id,
        status="REPLAY_FAILED",
        error_message=failed_reasons,
        raw_message=event,
    )
    return 502, {
        "dlq_id": dlq_id,
        "event_id": event["event_id"],
        "status": "REPLAY_FAILED",
        "message": failed_reasons,
        "replayed_destinations": target_destinations,
        "results": results,
    }
