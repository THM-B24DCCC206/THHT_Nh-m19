import { ReloadOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Row,
  Segmented,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { errorDescription, toApiError } from "../api/client";
import { middlewareApi } from "../api/middleware";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import { useHealth } from "../contexts/HealthContext";
import type { AuditLog } from "../types/api";

export function OverviewPage() {
  const {
    health,
    error: healthError,
    loading: healthLoading,
    lastSync,
    pollMs,
    setPollMs,
    refresh,
  } = useHealth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [logsError, setLogsError] = useState<string>();
  const [logsLoading, setLogsLoading] = useState(true);

  const loadLogs = useCallback(async (signal?: AbortSignal) => {
    setLogsLoading(true);
    try {
      setLogs((await middlewareApi.logs({ limit: 10 }, signal)).logs);
      setLogsError(undefined);
    } catch (reason) {
      if (toApiError(reason).kind !== "cancelled") {
        setLogsError(errorDescription(reason));
        setLogs([]);
      }
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void loadLogs(controller.signal));
    return () => controller.abort();
  }, [loadLogs]);
  useEffect(() => {
    if (!pollMs) return;
    const timer = window.setInterval(() => void loadLogs(), pollMs);
    return () => window.clearInterval(timer);
  }, [loadLogs, pollMs]);

  const refreshAll = () => Promise.all([refresh(), loadLogs()]);
  const metrics = health
    ? ([
        [
          "Bản ghi audit",
          health.summary.total_logs,
          "Số dòng log, không phải số event",
        ],
        ["Tổng bản ghi DLQ", health.summary.total_dlq, "GET /api/health"],
        ["DLQ đang chờ", health.summary.pending_dlq, "Cần operator xử lý"],
        [
          "Replay thành công",
          health.summary.replayed_dlq,
          "Bản ghi đã re-drive",
        ],
      ] as const)
    : [];

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description={`Dữ liệu thật từ Middleware${lastSync ? ` · đồng bộ ${lastSync}` : ""}`}
        extra={
          <>
            <Segmented
              value={pollMs}
              onChange={(value) => setPollMs(Number(value))}
              options={[
                { label: "Tắt polling", value: 0 },
                { label: "10 giây", value: 10000 },
                { label: "30 giây", value: 30000 },
              ]}
            />
            <Button
              icon={<ReloadOutlined />}
              loading={healthLoading || logsLoading}
              onClick={() => void refreshAll()}
            >
              Làm mới
            </Button>
          </>
        }
      />
      {(healthError || logsError) && (
        <Alert
          className="section-gap"
          type="error"
          showIcon
          title="Middleware offline hoặc không thể đọc dữ liệu"
          description={healthError ?? logsError}
        />
      )}
      {healthLoading && !health ? (
        <Card>
          <Skeleton active />
        </Card>
      ) : (
        <>
          <Row gutter={[16, 16]}>
            {(health
              ? metrics
              : ([
                  ["Bản ghi audit", "—", "Offline"],
                  ["Tổng bản ghi DLQ", "—", "Offline"],
                  ["DLQ đang chờ", "—", "Offline"],
                  ["Replay thành công", "—", "Offline"],
                ] as const)
            ).map(([title, value, note]) => (
              <Col xs={24} sm={12} xl={6} key={title}>
                <Card className="kpi-card">
                  <Statistic title={title} value={value} />
                  <Typography.Text type="secondary" className="kpi-description">
                    {note}
                  </Typography.Text>
                </Card>
              </Col>
            ))}
          </Row>
          {health?.summary.pending_dlq ? (
            <Alert
              className="section-gap"
              type="warning"
              showIcon
              title={`${health.summary.pending_dlq} thông điệp đang chờ trong DLQ`}
              action={<Link to="/dlq?status=PENDING">Mở DLQ</Link>}
            />
          ) : null}
          <Row gutter={[16, 16]} className="section-gap">
            <Col xs={24} xl={12}>
              <Card title="Cấu hình Middleware" className="equal-height-card">
                {health ? (
                  <Descriptions
                    column={1}
                    size="small"
                    items={[
                      {
                        key: "retry",
                        label: "Số lần gửi tối đa",
                        children: health.config.max_retries,
                      },
                      {
                        key: "backoff",
                        label: "Backoff",
                        children: health.config.retry_backoff_seconds
                          .map((n) => `${n}s`)
                          .join(" → "),
                      },
                      {
                        key: "timeout",
                        label: "Timeout mỗi đích",
                        children: `${health.config.request_timeout_seconds}s`,
                      },
                      {
                        key: "status",
                        label: "Middleware",
                        children: (
                          <StatusTag
                            value={
                              health.status === "OK" ? "ONLINE" : health.status
                            }
                          />
                        ),
                      },
                    ]}
                  />
                ) : (
                  <Empty description="Không có cấu hình khi Middleware offline" />
                )}
              </Card>
            </Col>
            <Col xs={24} xl={12}>
              <Card title="Integration topology" className="equal-height-card">
                <div className="topology">
                  <Tag>Producer</Tag>
                  <span>→</span>
                  <StatusTag value={health ? "ONLINE" : "OFFLINE"} />
                  <span>→</span>
                  {["Finance", "LMS", "Notification"].map((name) => (
                    <Space key={name} orientation="vertical" size={0}>
                      <Tag>{name}</Tag>
                      <Typography.Text type="secondary">
                        UNVERIFIED
                      </Typography.Text>
                    </Space>
                  ))}
                  <span>↘</span>
                  <Tag color="error">DLQ</Tag>
                </div>
                <Typography.Paragraph type="secondary" className="section-gap">
                  Health Middleware không chứng minh các dịch vụ đích đang
                  online; dashboard không suy diễn trạng thái của chúng.
                </Typography.Paragraph>
              </Card>
            </Col>
          </Row>
          <Card title="Hoạt động gần đây" className="section-gap">
            <Table<AuditLog>
              size="small"
              loading={logsLoading}
              rowKey="id"
              dataSource={logs}
              pagination={false}
              locale={{ emptyText: <Empty description="Chưa có audit log" /> }}
              scroll={{ x: 760 }}
              columns={[
                {
                  title: "Event",
                  dataIndex: "event_id",
                  render: (value: string) => (
                    <Typography.Text code>{value}</Typography.Text>
                  ),
                },
                { title: "Đích", dataIndex: "destination" },
                { title: "Lần gửi", dataIndex: "attempt" },
                {
                  title: "Trạng thái",
                  dataIndex: "status",
                  render: (value: string) => <StatusTag value={value} />,
                },
                {
                  title: "HTTP",
                  dataIndex: "http_status",
                  render: (value: number | null) => value ?? "—",
                },
                { title: "Thời gian", dataIndex: "created_at" },
              ]}
            />
          </Card>
        </>
      )}
    </>
  );
}
