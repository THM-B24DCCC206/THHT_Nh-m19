import {
  DownloadOutlined,
  ExperimentOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Row,
  Space,
  Tabs,
  Timeline,
  Typography,
} from "antd";
import { useMemo, useState } from "react";
import { destinationApi, type ServiceName } from "../api/services";
import { errorDescription } from "../api/client";
import { middlewareApi } from "../api/middleware";
import { JsonBlock } from "../components/JsonBlock";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import { createEvent, invalidEvent, uniqueEventId } from "../fixtures/events";
import {
  isReplaySuccess,
  type EventResponse,
  type HttpResult,
  type IntegrationEvent,
  type ScenarioEvidence,
} from "../types/api";

type Scenario = {
  id: number;
  title: string;
  preconditions: string;
  expected: string;
  required: ServiceName[];
};
const scenarios: Scenario[] = [
  {
    id: 1,
    title: "Đăng ký có học phí",
    preconditions: "Finance và Notification khả dụng, mode NORMAL.",
    expected: "R1, DELIVERED; Finance + Notification SUCCESS lần gửi đầu.",
    required: ["finance", "notification"],
  },
  {
    id: 2,
    title: "Thanh toán thành công",
    preconditions: "LMS và Notification khả dụng, mode NORMAL.",
    expected: "R3, DELIVERED; LMS + Notification SUCCESS lần gửi đầu.",
    required: ["lms", "notification"],
  },
  {
    id: 3,
    title: "Hủy đăng ký",
    preconditions: "Cả ba dịch vụ khả dụng, mode NORMAL.",
    expected: "R4, DELIVERED; Finance + LMS + Notification SUCCESS.",
    required: ["finance", "lms", "notification"],
  },
  {
    id: 4,
    title: "Thông điệp sai định dạng",
    preconditions: "Chỉ cần Middleware khả dụng.",
    expected: "HTTP 400, R5, INVALID_FORMAT, attempt=0 và lưu DLQ.",
    required: [],
  },
  {
    id: 5,
    title: "Finance lỗi tạm thời",
    preconditions:
      "Finance + Notification khả dụng; Finance hỗ trợ fault mode.",
    expected:
      "Finance RETRYING 2 lần rồi SUCCESS attempt=3; overall DELIVERED.",
    required: ["finance", "notification"],
  },
  {
    id: 6,
    title: "Finance lỗi kéo dài + Replay",
    preconditions:
      "Finance + Notification khả dụng; Finance hỗ trợ fault mode.",
    expected:
      "Finance vào DLQ sau 3 lần; khôi phục NORMAL; chỉ replay Finance thành công.",
    required: ["finance", "notification"],
  },
];
const initialEvidence = (): Record<number, ScenarioEvidence> =>
  Object.fromEntries(
    scenarios.map((item) => [
      item.id,
      { status: "NOT_RUN", actual: "Chưa chạy trên API thật." },
    ]),
  );
function destinationsOk(response: EventResponse, expected: ServiceName[]) {
  return (
    response.results.length === expected.length &&
    expected.every((destination) =>
      response.results.some(
        (result) =>
          result.destination === destination && result.status === "SUCCESS",
      ),
    )
  );
}

export function TestLabPage() {
  const [selectedId, setSelectedId] = useState(1);
  const [evidence, setEvidence] = useState(initialEvidence);
  const [running, setRunning] = useState<number>();
  const selected = scenarios.find((item) => item.id === selectedId)!;
  const result = evidence[selectedId];
  async function requireServices(required: ServiceName[], trace: unknown[]) {
    for (const service of required) {
      const records = await destinationApi.records(service);
      trace.push({ request: `GET /api/${service}/records`, response: records });
      const normal = await destinationApi.setFaultMode(service, {
        mode: "NORMAL",
      });
      trace.push({
        request: `POST /api/${service}/fault-mode`,
        body: { mode: "NORMAL" },
        response: normal,
      });
    }
  }
  async function run(scenario: Scenario) {
    setRunning(scenario.id);
    const eventId = uniqueEventId(`EVT-TC0${scenario.id}`);
    const trace: unknown[] = [];
    let next: ScenarioEvidence = {
      status: "BLOCKED",
      actual: "Không thể bắt đầu.",
      eventId,
    };
    let restoreWarning: string | undefined;
    try {
      const health = await middlewareApi.health();
      trace.push({ request: "GET /api/health", response: health });
      await requireServices(scenario.required, trace);
      if (scenario.id === 5) {
        const response = await destinationApi.setFaultMode("finance", {
          mode: "TRANSIENT_FAIL",
          fail_times: 2,
        });
        trace.push({
          request: "POST /api/finance/fault-mode",
          body: { mode: "TRANSIENT_FAIL", fail_times: 2 },
          response,
        });
      }
      if (scenario.id === 6) {
        const response = await destinationApi.setFaultMode("finance", {
          mode: "PERSISTENT_FAIL",
        });
        trace.push({
          request: "POST /api/finance/fault-mode",
          body: { mode: "PERSISTENT_FAIL" },
          response,
        });
      }
      const input: IntegrationEvent | string =
        scenario.id === 4
          ? JSON.stringify(invalidEvent(eventId))
          : createEvent(
              scenario.id === 2
                ? "payment.completed"
                : scenario.id === 3
                  ? "registration.cancelled"
                  : "registration.created",
              eventId,
            );
      const sent: HttpResult<EventResponse> =
        await middlewareApi.sendEvent(input);
      trace.push({
        request: "POST /api/events",
        body: typeof input === "string" ? JSON.parse(input) : input,
        httpStatus: sent.httpStatus,
        durationMs: sent.durationMs,
        response: sent.data,
      });
      let logs = (await middlewareApi.logs({ event_id: eventId, limit: 500 }))
        .logs;
      let dlq = (await middlewareApi.dlq({ event_id: eventId, limit: 500 }))
        .messages;
      let pass = false;
      let actual = `${sent.httpStatus} ${sent.data.overall_status ?? sent.data.error}`;
      let replay: unknown;
      if (scenario.id === 1)
        pass =
          sent.httpStatus === 200 &&
          sent.data.rule_matched === "R1" &&
          sent.data.overall_status === "DELIVERED" &&
          destinationsOk(sent.data, ["finance", "notification"]) &&
          ["finance", "notification"].every((d) =>
            logs.some(
              (log) =>
                log.destination === d &&
                log.status === "SUCCESS" &&
                log.attempt === 1,
            ),
          );
      if (scenario.id === 2)
        pass =
          sent.httpStatus === 200 &&
          sent.data.rule_matched === "R3" &&
          sent.data.overall_status === "DELIVERED" &&
          destinationsOk(sent.data, ["lms", "notification"]) &&
          ["lms", "notification"].every((d) =>
            logs.some(
              (log) =>
                log.destination === d &&
                log.status === "SUCCESS" &&
                log.attempt === 1,
            ),
          );
      if (scenario.id === 3)
        pass =
          sent.httpStatus === 200 &&
          sent.data.rule_matched === "R4" &&
          sent.data.overall_status === "DELIVERED" &&
          destinationsOk(sent.data, ["finance", "lms", "notification"]) &&
          ["finance", "lms", "notification"].every((d) =>
            logs.some(
              (log) => log.destination === d && log.status === "SUCCESS",
            ),
          );
      if (scenario.id === 4)
        pass =
          sent.httpStatus === 400 &&
          sent.data.rule_matched === "R5" &&
          sent.data.error === "INVALID_FORMAT" &&
          sent.data.overall_status === "SENT_TO_DLQ" &&
          logs.some(
            (log) => log.status === "INVALID_FORMAT" && log.attempt === 0,
          ) &&
          dlq.some(
            (item) =>
              item.reason_type === "INVALID_FORMAT" && item.attempts === 0,
          );
      if (scenario.id === 5) {
        const finance = sent.data.results.find(
          (item) => item.destination === "finance",
        );
        const financeLogs = logs.filter((log) => log.destination === "finance");
        pass =
          sent.httpStatus === 200 &&
          sent.data.overall_status === "DELIVERED" &&
          finance?.status === "SUCCESS" &&
          finance.attempts === 3 &&
          financeLogs.filter((log) => log.status === "RETRYING").length === 2 &&
          financeLogs.some(
            (log) => log.status === "SUCCESS" && log.attempt === 3,
          );
      }
      if (scenario.id === 6) {
        const failed = sent.data.results.find(
          (item) => item.destination === "finance",
        );
        const pending = dlq.find(
          (item) =>
            item.destination === "finance" &&
            item.reason_type === "MAX_RETRY_EXCEEDED",
        );
        if (
          sent.data.overall_status === "PARTIAL_DLQ" &&
          failed?.status === "FAILED_TO_DLQ" &&
          failed.attempts === 3 &&
          pending
        ) {
          const normal = await destinationApi.setFaultMode("finance", {
            mode: "NORMAL",
          });
          trace.push({
            request: "POST /api/finance/fault-mode",
            body: { mode: "NORMAL" },
            response: normal,
          });
          const replayResult = await middlewareApi.replay(pending.dlq_id);
          replay = replayResult;
          trace.push({
            request: `POST /api/dlq/${pending.dlq_id}/replay`,
            body: "(empty)",
            httpStatus: replayResult.httpStatus,
            response: replayResult.data,
          });
          logs = (await middlewareApi.logs({ event_id: eventId, limit: 500 }))
            .logs;
          dlq = (await middlewareApi.dlq({ event_id: eventId, limit: 500 }))
            .messages;
          const replayDestinations = isReplaySuccess(replayResult.data)
            ? replayResult.data.replayed_destinations
            : [];
          const replayLogs = logs.filter((log) => log.is_replay);
          pass =
            replayResult.httpStatus === 200 &&
            isReplaySuccess(replayResult.data) &&
            replayDestinations.length === 1 &&
            replayDestinations[0] === "finance" &&
            replayLogs.length > 0 &&
            replayLogs.every((log) => log.destination === "finance") &&
            dlq.some(
              (item) =>
                item.dlq_id === pending.dlq_id &&
                item.status === "REPLAYED_SUCCESS",
            );
          actual += `; replay ${replayResult.httpStatus} ${isReplaySuccess(replayResult.data) ? replayResult.data.status : replayResult.data.error}, destinations=${replayDestinations.join(",")}`;
        }
      }
      next = {
        status: pass ? "PASS" : "FAIL",
        actual: pass
          ? `Khớp toàn bộ assertion: ${actual}`
          : `Không khớp expected: ${actual}`,
        eventId,
        request: trace,
        response: sent,
        httpStatus: sent.httpStatus,
        durationMs: sent.durationMs,
        logs,
        dlq,
        replay,
      };
    } catch (reason) {
      next = {
        status: "BLOCKED",
        actual: `Prerequisite/API bị chặn: ${errorDescription(reason)}`,
        eventId,
        request: trace,
      };
    } finally {
      if (scenario.id === 5 || scenario.id === 6) {
        try {
          const restored = await destinationApi.setFaultMode("finance", {
            mode: "NORMAL",
          });
          trace.push({ finally: "Restore Finance NORMAL", response: restored });
        } catch (reason) {
          restoreWarning = `Không khôi phục được Finance NORMAL: ${errorDescription(reason)}`;
        }
      }
      next = { ...next, request: trace, warning: restoreWarning };
      setEvidence((current) => ({ ...current, [scenario.id]: next }));
      setRunning(undefined);
    }
  }
  function exportEvidence() {
    const blob = new Blob(
      [JSON.stringify({ scenario: selected, evidence: result }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `TV3-${selected.id}-${result.eventId ?? "not-run"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
  const timeline = useMemo(
    () =>
      (result.logs ?? [])
        .slice()
        .reverse()
        .map((log) => ({
          color:
            log.status === "SUCCESS"
              ? "green"
              : log.status === "RETRYING"
                ? "orange"
                : "red",
          children: (
            <Space orientation="vertical" size={0}>
              <Space>
                <StatusTag value={log.status} />
                <Typography.Text code>{log.destination}</Typography.Text>
                <Typography.Text>attempt {log.attempt}</Typography.Text>
              </Space>
              <Typography.Text type="secondary">
                {log.created_at} · HTTP {log.http_status ?? "—"} ·{" "}
                {log.latency_ms ?? "—"} ms
              </Typography.Text>
            </Space>
          ),
        })),
    [result.logs],
  );
  return (
    <>
      <PageHeader
        title="Test Scenario Lab"
        description="Runner dùng API thật. Không scenario nào tự chạy hoặc mặc định PASS."
        extra={
          <>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => setEvidence(initialEvidence())}
            >
              Reset kết quả
            </Button>
            <Button
              icon={<DownloadOutlined />}
              disabled={result.status === "NOT_RUN"}
              onClick={exportEvidence}
            >
              Export evidence
            </Button>
          </>
        }
      />
      <Alert
        type="warning"
        showIcon
        title="Các scenario có fault injection sẽ thay đổi trạng thái dịch vụ"
        description="Runner probe service, cấu hình mode, gửi event, xác minh logs/DLQ và cố khôi phục Finance NORMAL trong finally."
      />
      <Row gutter={[16, 16]} className="section-gap">
        <Col xs={24} xl={9}>
          <Card title="6 kịch bản bắt buộc">
            <Space orientation="vertical" className="full-width">
              {scenarios.map((item) => (
                <Button
                  key={item.id}
                  className={
                    item.id === selectedId
                      ? "scenario-button selected-list-item"
                      : "scenario-button"
                  }
                  onClick={() => setSelectedId(item.id)}
                >
                  <span>
                    <strong>{`TC0${item.id} · ${item.title}`}</strong>
                    <small>
                      {evidence[item.id].eventId ?? "Chưa có event_id"}
                    </small>
                  </span>
                  <StatusTag value={evidence[item.id].status} />
                </Button>
              ))}
            </Space>
          </Card>
        </Col>
        <Col xs={24} xl={15}>
          <Card
            title={`TC0${selected.id} · ${selected.title}`}
            extra={
              <Button
                type="primary"
                icon={<ExperimentOutlined />}
                loading={running === selected.id}
                disabled={running !== undefined}
                onClick={() => void run(selected)}
              >
                Chạy scenario
              </Button>
            }
          >
            <Descriptions
              column={1}
              size="small"
              items={[
                {
                  key: "status",
                  label: "Verdict",
                  children: <StatusTag value={result.status} />,
                },
                {
                  key: "pre",
                  label: "Preconditions",
                  children: selected.preconditions,
                },
                {
                  key: "expected",
                  label: "Expected",
                  children: selected.expected,
                },
                { key: "actual", label: "Actual", children: result.actual },
                {
                  key: "event",
                  label: "Event ID",
                  children: result.eventId ? (
                    <Typography.Text code copyable>
                      {result.eventId}
                    </Typography.Text>
                  ) : (
                    "—"
                  ),
                },
                {
                  key: "http",
                  label: "HTTP / client duration",
                  children: result.httpStatus
                    ? `${result.httpStatus} / ${result.durationMs} ms`
                    : "—",
                },
              ]}
            />
            {result.warning && (
              <Alert
                className="section-gap"
                type="warning"
                showIcon
                title="Cleanup warning"
                description={result.warning}
              />
            )}
            <Tabs
              className="section-gap"
              items={[
                {
                  key: "http",
                  label: "HTTP evidence",
                  children: result.request ? (
                    <JsonBlock value={result.request} />
                  ) : (
                    <Empty description="Chạy scenario để thu bằng chứng" />
                  ),
                },
                {
                  key: "timeline",
                  label: `Audit logs (${result.logs?.length ?? 0})`,
                  children: timeline.length ? (
                    <Timeline items={timeline} />
                  ) : (
                    <Empty description="Chưa có audit verification" />
                  ),
                },
                {
                  key: "dlq",
                  label: `DLQ (${result.dlq?.length ?? 0})`,
                  children: result.dlq?.length ? (
                    <JsonBlock value={result.dlq} />
                  ) : (
                    <Empty description="Không có DLQ evidence" />
                  ),
                },
                {
                  key: "replay",
                  label: "Replay",
                  children: result.replay ? (
                    <JsonBlock value={result.replay} />
                  ) : (
                    <Empty description="Chỉ TC06 có replay evidence" />
                  ),
                },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </>
  );
}
