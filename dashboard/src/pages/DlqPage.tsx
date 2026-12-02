import { EyeOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tooltip,
  Typography,
} from "antd";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { errorDescription, toApiError } from "../api/client";
import { middlewareApi, type DlqFilters } from "../api/middleware";
import { JsonBlock } from "../components/JsonBlock";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import {
  hasReplayStatus,
  isReplaySuccess,
  type AuditLog,
  type DlqMessage,
  type HttpResult,
  type ReplayResponse,
} from "../types/api";
import { readSearchParams, writeSearchParams } from "../utils/searchParams";

type ReplayEvidence = {
  result: HttpResult<ReplayResponse>;
  refreshedLogs: AuditLog[];
};
function rawText(raw: unknown) {
  return typeof raw === "string" ? raw : JSON.stringify(raw, null, 2);
}

function reasonLabel(value: string) {
  return {
    MAX_RETRY_EXCEEDED: "MAX_RETRY",
    INVALID_FORMAT: "INVALID",
    NON_RETRYABLE_ERROR: "NON_RETRYABLE",
  }[value] ?? value;
}

export function DlqPage() {
  const [params, setParams] = useSearchParams();
  const [form] = Form.useForm<DlqFilters>();
  const [messages, setMessages] = useState<DlqMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<DlqMessage>();
  const [editor, setEditor] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [replayEvidence, setReplayEvidence] = useState<ReplayEvidence>();
  const replayLock = useRef(false);
  const queryKey = params.toString();
  const load = useCallback(
    async (filters?: DlqFilters, signal?: AbortSignal) => {
      setLoading(true);
      try {
        const data = await middlewareApi.dlq(
          { ...filters, limit: 500 },
          signal,
        );
        setMessages(data.messages);
        setError(undefined);
        setSelected((current) =>
          current
            ? (data.messages.find((item) => item.dlq_id === current.dlq_id) ??
              current)
            : undefined,
        );
      } catch (reason) {
        if (toApiError(reason).kind !== "cancelled") {
          setError(errorDescription(reason));
          setMessages([]);
        }
      } finally {
        setLoading(false);
      }
    },
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    const filters = readSearchParams(params, [
      "status",
      "event_id",
      "destination",
    ] as const);
    queueMicrotask(() => {
      form.setFieldsValue(filters);
      void load(filters, controller.signal);
    });
    return () => controller.abort();
  }, [form, load, params, queryKey]);
  function open(item: DlqMessage) {
    setSelected(item);
    setEditor(rawText(item.raw_message));
    setReplayEvidence(undefined);
  }
  const original = selected ? rawText(selected.raw_message) : "";
  const modified = editor !== original;
  const parsed = useMemo(() => {
    if (!modified) return { valid: true as const, value: undefined };
    try {
      const value: unknown = JSON.parse(editor);
      if (!value || typeof value !== "object" || Array.isArray(value))
        throw new Error("Replay body phải là JSON object.");
      return { valid: true as const, value: value as Record<string, unknown> };
    } catch (reason) {
      return {
        valid: false as const,
        error: reason instanceof Error ? reason.message : "JSON không hợp lệ",
      };
    }
  }, [editor, modified]);
  async function replay() {
    if (
      !selected ||
      !parsed.valid ||
      selected.status === "REPLAYED_SUCCESS" ||
      replayLock.current
    )
      return;
    replayLock.current = true;
    setReplaying(true);
    setError(undefined);
    try {
      const result = await middlewareApi.replay(selected.dlq_id, parsed.value);
      const [logs] = await Promise.all([
        middlewareApi.logs({ event_id: selected.event_id, limit: 500 }),
        load(form.getFieldsValue()),
      ]);
      setReplayEvidence({ result, refreshedLogs: logs.logs });
      setConfirmOpen(false);
      if (result.httpStatus >= 400)
        setError(
          "message" in result.data
            ? result.data.message
            : `Replay thất bại HTTP ${result.httpStatus}`,
        );
    } catch (reason) {
      setError(errorDescription(reason));
      setConfirmOpen(false);
    } finally {
      replayLock.current = false;
      setReplaying(false);
    }
  }
  return (
    <>
      <PageHeader
        title="Dead-Letter Queue"
        description="Inspect, sửa JSON và replay có xác nhận. Dashboard không tự động replay."
        extra={
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => void load(form.getFieldsValue())}
          >
            Làm mới
          </Button>
        }
      />
      {error && (
        <Alert
          type="error"
          showIcon
          title="DLQ operation failed"
          description={error}
          className="section-gap"
        />
      )}
      <Card>
        <Form
          form={form}
          layout="inline"
          onFinish={(filters) => writeSearchParams(setParams, filters)}
        >
          <Form.Item name="event_id">
            <Input allowClear placeholder="event_id" />
          </Form.Item>
          <Form.Item name="destination">
            <Select
              allowClear
              placeholder="destination"
              style={{ width: 150 }}
              options={["finance", "lms", "notification", "dlq"].map(
                (value) => ({ value }),
              )}
            />
          </Form.Item>
          <Form.Item name="status">
            <Select
              allowClear
              placeholder="status"
              style={{ width: 190 }}
              options={["PENDING", "REPLAYED_SUCCESS", "REPLAY_FAILED"].map(
                (value) => ({ value }),
              )}
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SearchOutlined />}
              >
                Lọc API
              </Button>
              <Button onClick={() => writeSearchParams(setParams, {})}>
                Xóa lọc
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
      <Card className="section-gap">
        <Table<DlqMessage>
          size="small"
          loading={loading}
          tableLayout="fixed"
          rowKey="dlq_id"
          dataSource={messages}
          locale={{
            emptyText: <Empty description="Không có thông điệp DLQ phù hợp" />,
          }}
          scroll={{ x: 1100 }}
          columns={[
            {
              title: "DLQ ID",
              dataIndex: "dlq_id",
              sorter: (a, b) => a.dlq_id - b.dlq_id,
            },
            {
              title: "Event ID",
              dataIndex: "event_id",
              width: 220,
              ellipsis: true,
              render: (value: string) => (
                <Typography.Text code ellipsis={{ tooltip: value }}>
                  {value}
                </Typography.Text>
              ),
            },
            { title: "Destination", dataIndex: "destination", width: 130 },
            {
              title: "Reason",
              dataIndex: "reason_type",
              width: 160,
              ellipsis: true,
              render: (value: string) => (
                <Tooltip title={value}>
                  <span><StatusTag value={reasonLabel(value)} /></span>
                </Tooltip>
              ),
            },
            { title: "Attempts", dataIndex: "attempts", width: 90, align: "center" },
            {
              title: "Status",
              dataIndex: "status",
              width: 170,
              render: (value: string) => <StatusTag value={value} />,
            },
            { title: "Created", dataIndex: "created_at", width: 190 },
            {
              title: "Action",
              fixed: "right",
              width: 120,
              render: (_, item) => (
                <Button icon={<EyeOutlined />} onClick={() => open(item)}>
                  Chi tiết
                </Button>
              ),
            },
          ]}
        />
      </Card>
      <Drawer
        title={selected ? `DLQ #${selected.dlq_id}` : "DLQ detail"}
        size={640}
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        extra={
          selected && (
            <Tooltip
              title={
                selected.status === "REPLAYED_SUCCESS"
                  ? `Đã replay thành công lúc ${selected.replayed_at}; khóa để tránh xử lý trùng.`
                  : undefined
              }
            >
              <span>
                <Button
                  type="primary"
                  disabled={
                    selected.status === "REPLAYED_SUCCESS" ||
                    replaying ||
                    !parsed.valid
                  }
                  loading={replaying}
                  onClick={() => setConfirmOpen(true)}
                >
                  Replay
                </Button>
              </span>
            </Tooltip>
          )
        }
      >
        {selected && (
          <Space orientation="vertical" className="full-width">
            <Table
              size="small"
              showHeader={false}
              pagination={false}
              rowKey="key"
              dataSource={[
                ["event_id", selected.event_id],
                ["destination", selected.destination],
                ["reason_type", selected.reason_type],
                ["attempts", selected.attempts],
                ["status", selected.status],
                ["error_message", selected.error_message],
              ].map(([key, value]) => ({ key, value }))}
              columns={[
                { dataIndex: "key", width: 140 },
                {
                  dataIndex: "value",
                  render: (value: unknown) => String(value),
                },
              ]}
            />
            <Typography.Title level={5}>
              Raw message / JSON editor
            </Typography.Title>
            <JsonBlock value={editor} editable onChange={setEditor} rows={16} />
            {!parsed.valid && (
              <Alert
                type="error"
                showIcon
                title="JSON không hợp lệ"
                description={parsed.error}
              />
            )}
            {modified && parsed.valid && (
              <Alert
                type="warning"
                showIcon
                title="Payload đã sửa"
                description="Replay sẽ gửi JSON object trong editor thay cho raw_message gốc."
              />
            )}
            {replayEvidence && (
              <Alert
                type={
                  isReplaySuccess(replayEvidence.result.data) &&
                  replayEvidence.result.httpStatus < 400
                    ? "success"
                    : "error"
                }
                showIcon
                title={`${replayEvidence.result.httpStatus} ${hasReplayStatus(replayEvidence.result.data) ? replayEvidence.result.data.status : replayEvidence.result.data.error}`}
                description={`Đã refresh DLQ và đọc lại ${replayEvidence.refreshedLogs.length} audit log cho event này.`}
              />
            )}
            {replayEvidence && <JsonBlock value={replayEvidence.result.data} />}
          </Space>
        )}
      </Drawer>
      <Modal
        title="Xác nhận Replay"
        open={confirmOpen}
        confirmLoading={replaying}
        okText="Replay ngay"
        cancelText="Hủy"
        onCancel={() => setConfirmOpen(false)}
        onOk={() => void replay()}
      >
        <Typography.Paragraph>
          Thao tác gửi lại có thể tạo side effect ở dịch vụ đích.
        </Typography.Paragraph>
        {selected && (
          <Space orientation="vertical">
            <Typography.Text>
              DLQ: <Typography.Text code>{selected.dlq_id}</Typography.Text>
            </Typography.Text>
            <Typography.Text>
              Event: <Typography.Text code>{selected.event_id}</Typography.Text>
            </Typography.Text>
            <Typography.Text>
              Đích:{" "}
              <Typography.Text code>
                {selected.destination === "dlq"
                  ? "Tất cả đích khớp rule"
                  : selected.destination}
              </Typography.Text>
            </Typography.Text>
            <Typography.Text>
              Payload: {modified ? "ĐÃ SỬA" : "GIỮ NGUYÊN"}
            </Typography.Text>
          </Space>
        )}
      </Modal>
    </>
  );
}
