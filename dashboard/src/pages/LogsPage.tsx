import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Drawer,
  Empty,
  Form,
  Input,
  Select,
  Space,
  Switch,
  Table,
  Typography,
} from "antd";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { errorDescription, toApiError } from "../api/client";
import { middlewareApi, type LogFilters } from "../api/middleware";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import type { AuditLog } from "../types/api";
import { readSearchParams, writeSearchParams } from "../utils/searchParams";

export function LogsPage() {
  const [params, setParams] = useSearchParams();
  const [form] = Form.useForm<LogFilters>();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<AuditLog>();
  const replayOnly = params.get("is_replay") === "true";
  const queryKey = params.toString();
  const load = useCallback(
    async (filters?: LogFilters, signal?: AbortSignal) => {
      setLoading(true);
      try {
        const data = await middlewareApi.logs(
          { ...filters, limit: 500 },
          signal,
        );
        setLogs(data.logs);
        setError(undefined);
      } catch (reason) {
        if (toApiError(reason).kind !== "cancelled") {
          setError(errorDescription(reason));
          setLogs([]);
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
      "event_id",
      "destination",
      "status",
    ] as const);
    queueMicrotask(() => {
      form.setFieldsValue(filters);
      void load(filters, controller.signal);
    });
    return () => controller.abort();
  }, [form, load, params, queryKey]);
  const visible = useMemo(
    () => (replayOnly ? logs.filter((log) => log.is_replay) : logs),
    [logs, replayOnly],
  );
  return (
    <>
      <PageHeader
        title="Audit Log Explorer"
        description="Từng dòng là một lần xử lý hoặc lần gửi, không phải một event duy nhất."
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
      <Alert
        type="info"
        showIcon
        title="Cách đọc attempt"
        description="attempt=0: chưa gửi tới dịch vụ đích; attempt=1: lần gửi đầu tiên; attempt=3: tổng 3 lần gửi, tức 2 lần retry."
      />
      {error && (
        <Alert
          className="section-gap"
          type="error"
          showIcon
          title="Không đọc được audit logs"
          description={error}
        />
      )}
      <Card className="section-gap">
        <Form
          form={form}
          layout="inline"
          onFinish={(filters) =>
            writeSearchParams(setParams, { ...filters, is_replay: replayOnly })
          }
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
              options={[
                "SUCCESS",
                "RETRYING",
                "INVALID_FORMAT",
                "NON_RETRYABLE",
                "MAX_RETRY_EXCEEDED",
              ].map((value) => ({ value }))}
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button
                htmlType="submit"
                type="primary"
                icon={<SearchOutlined />}
              >
                Lọc API
              </Button>
              <Button onClick={() => writeSearchParams(setParams, {})}>
                Xóa lọc
              </Button>
            </Space>
          </Form.Item>
          <Form.Item label="Chỉ replay">
            <Switch
              checked={replayOnly}
              onChange={(checked) =>
                writeSearchParams(setParams, {
                  ...form.getFieldsValue(),
                  is_replay: checked,
                })
              }
            />
          </Form.Item>
        </Form>
      </Card>
      <Card className="section-gap">
        <Table<AuditLog>
          size="small"
          loading={loading}
          rowKey="id"
          dataSource={visible}
          locale={{ emptyText: <Empty description="Không có log phù hợp" /> }}
          scroll={{ x: 1250 }}
          onRow={(record) => ({
            onClick: () => setSelected(record),
            tabIndex: 0,
            onKeyDown: (event) => {
              if (event.key === "Enter") setSelected(record);
            },
          })}
          columns={[
            {
              title: "Event ID",
              dataIndex: "event_id",
              sorter: (a, b) => a.event_id.localeCompare(b.event_id),
              render: (value: string) => (
                <Typography.Text code>{value}</Typography.Text>
              ),
            },
            { title: "Event type", dataIndex: "event_type" },
            {
              title: "Rule",
              dataIndex: "rule_id",
              render: (value: string | null) => value ?? "—",
            },
            { title: "Destination", dataIndex: "destination" },
            {
              title: "Attempt",
              dataIndex: "attempt",
              sorter: (a, b) => a.attempt - b.attempt,
            },
            {
              title: "Status",
              dataIndex: "status",
              render: (value: string) => <StatusTag value={value} />,
            },
            {
              title: "HTTP",
              dataIndex: "http_status",
              render: (value: number | null) => value ?? "—",
            },
            {
              title: "Latency",
              dataIndex: "latency_ms",
              sorter: (a, b) => (a.latency_ms ?? 0) - (b.latency_ms ?? 0),
              render: (value: number | null) =>
                value == null ? "—" : `${value} ms`,
            },
            {
              title: "Replay",
              dataIndex: "is_replay",
              render: (value: boolean) =>
                value ? <StatusTag value="REPLAY" /> : "—",
            },
            {
              title: "Created",
              dataIndex: "created_at",
              sorter: (a, b) => a.created_at.localeCompare(b.created_at),
            },
          ]}
        />
      </Card>
      <Drawer
        title="Chi tiết Audit Log"
        size={560}
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
      >
        {selected && (
          <Space orientation="vertical" className="full-width">
            <Typography.Text code copyable>
              {selected.event_id}
            </Typography.Text>
            <Table
              size="small"
              showHeader={false}
              pagination={false}
              rowKey="key"
              dataSource={Object.entries(selected).map(([key, value]) => ({
                key,
                value,
              }))}
              columns={[
                { dataIndex: "key", width: 150 },
                {
                  dataIndex: "value",
                  render: (value: unknown) =>
                    typeof value === "boolean"
                      ? String(value)
                      : value == null
                        ? "—"
                        : String(value),
                },
              ]}
            />
            {selected.error_message && (
              <Alert
                type="error"
                showIcon
                title="Error message"
                description={selected.error_message}
              />
            )}
          </Space>
        )}
      </Drawer>
    </>
  );
}
