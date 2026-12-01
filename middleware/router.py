import json
from pathlib import Path
from typing import Any

import config


def load_routing_rules(rules_path: Path | None = None) -> dict[str, Any]:
    path = rules_path or config.ROUTING_RULES_PATH
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _match_condition(payload: dict[str, Any], condition: dict[str, Any] | None) -> bool:
    if not condition:
        return True
    field = condition.get("field")
    operator = condition.get("operator")
    expected = condition.get("value")
    if field not in payload:
        return False
    actual = payload[field]

    if operator == "eq":
        return actual == expected
    if operator == "ne":
        return actual != expected
    if operator == "gt":
        return isinstance(actual, (int, float)) and actual > expected
    if operator == "gte":
        return isinstance(actual, (int, float)) and actual >= expected
    if operator == "lt":
        return isinstance(actual, (int, float)) and actual < expected
    if operator == "lte":
        return isinstance(actual, (int, float)) and actual <= expected
    return False


def match_routing_rule(
    event: dict[str, Any],
    rules_path: Path | None = None,
) -> dict[str, Any] | None:
    """
    Content-based Message Router:
    Tìm luật khớp với event_type và điều kiện nội dung trong payload.
    """
    rules_config = load_routing_rules(rules_path)
    event_type = event.get("event_type")
    payload = event.get("payload") or {}

    for rule in rules_config.get("rules", []):
        if rule.get("event_type") != event_type:
            continue
        if _match_condition(payload, rule.get("condition")):
            return rule
    return None
