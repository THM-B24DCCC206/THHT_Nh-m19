import { ReloadOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  InputNumber,
  Radio,
  Row,
  Space,
  Spin,
  Typography,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import { API_URLS } from "../constants/config";
import { destinationApi, type ServiceName } from "../api/services";
import { errorDescription, toApiError } from "../api/client";
import { JsonBlock } from "../components/JsonBlock";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import type { FaultMode } from "../types/api";

const services: ServiceName[] = ["finance", "lms", "notification"];
const validFaultModes = new Set<FaultMode>([
  "NORMAL",
  "TRANSIENT_FAIL",
  "PERSISTENT_FAIL",
]);

function extractFaultMode(records: unknown): {
  mode?: FaultMode;
  failTimes?: number;
} {
  if (!records || typeof records !== "object") return {};
  const fm = (records as Record<string, unknown>).fault_mode;
  if (!fm || typeof fm !== "object") return {};
  const record = fm as Record<string, unknown>;
  const mode =
    typeof record.mode === "string" &&
    validFaultModes.has(record.mode as FaultMode)
      ? (record.mode as FaultMode)
      : undefined;
  const failTimes =
    typeof record.fail_times === "number" && record.fail_times >= 1
      ? record.fail_times
      : undefined;
  return { mode, failTimes };
}

type ServiceState = {
  online?: boolean;
  loading: boolean;
  applying: boolean;
  mode?: FaultMode;
  failTimes: number;
  records?: unknown;
  response?: unknown;
  error?: string;
};
const initial = (): Record<ServiceName, ServiceState> => ({
  finance: { loading: true, applying: false, failTimes: 2 },
  lms: { loading: true, applying: false, failTimes: 2 },
  notification: { loading: true, applying: false, failTimes: 2 },
});

export function ServicesPage() {
  const [state, setState] = useState(initial);
  const patch = (service: ServiceName, next: Partial<ServiceState>) =>
    setState((current) => ({
      ...current,
      [service]: { ...current[service], ...next },
    }));
  const probe = useCallback(
    async (service: ServiceName, signal?: AbortSignal) => {
      patch(service, { loading: true });
      try {
        const records = await destinationApi.records(service, signal);
        const synced = extractFaultMode(records);
        patch(service, {
          online: true,
          records,
          error: undefined,
          ...(synced.mode ? { mode: synced.mode } : {}),
          ...(synced.failTimes ? { failTimes: synced.failTimes } : {}),
        });
      } catch (reason) {
        if (toApiError(reason).kind !== "cancelled")
          patch(service, {
            online: false,
            records: undefined,
            error: errorDescription(reason),
          });
      } finally {
        patch(service, { loading: false });
      }
    },
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    services.forEach((service) => void probe(service, controller.signal));
    return () => controller.abort();
  }, [probe]);
  async function apply(service: ServiceName) {
    const item = state[service];
    if (!item.mode) return;
    patch(service, { applying: true, response: undefined, error: undefined });
    try {
      const response = await destinationApi.setFaultMode(service, {
        mode: item.mode,
        ...(item.mode === "TRANSIENT_FAIL"
          ? { fail_times: item.failTimes }
          : {}),
      });
      patch(service, { response, online: true });
    } catch (reason) {
      patch(service, { online: false, error: errorDescription(reason) });
    } finally {
      patch(service, { applying: false });
    }
  }
  return (
    <>
      <PageHeader
        title="Service Control"
        description="Probe bằng GET /records, tự động đồng bộ fault mode hiện tại và cấu hình chế độ lỗi trực tiếp cho 3 dịch vụ đích."
        extra={
          <Button
            icon={<ReloadOutlined />}
            onClick={() => services.forEach((service) => void probe(service))}
          >
            Probe tất cả
          </Button>
        }
      />
      <Row gutter={[16, 16]}>
        {services.map((service) => {
          const item = state[service];
          return (
            <Col xs={24} xl={8} key={service}>
              <Card
                title={service.toUpperCase()}
                extra={
                  item.loading ? (
                    <Spin size="small" />
                  ) : (
                    <StatusTag
                      value={
                        item.online
                          ? "ONLINE"
                          : item.online === false
                            ? "OFFLINE"
                            : "UNVERIFIED"
                      }
                    />
                  )
                }
              >
                <Typography.Text code>{API_URLS[service]}</Typography.Text>
                {item.error && (
                  <Alert
                    className="section-gap"
                    type="error"
                    showIcon
                    title="Unavailable"
                    description={item.error}
                  />
                )}
                <Space
                  orientation="vertical"
                  className="full-width section-gap"
                >
                  <Typography.Text strong>
                    Fault mode hiện tại
                  </Typography.Text>
                  <Radio.Group
                    buttonStyle="solid"
                    value={item.mode}
                    onChange={(event) =>
                      patch(service, { mode: event.target.value as FaultMode })
                    }
                    options={[
                      "NORMAL",
                      "TRANSIENT_FAIL",
                      "PERSISTENT_FAIL",
                    ].map((value) => ({ label: value, value }))}
                  />
                  <Space>
                    <Typography.Text>fail_times</Typography.Text>
                    <InputNumber
                      min={1}
                      max={20}
                      value={item.failTimes}
                      disabled={item.mode !== "TRANSIENT_FAIL"}
                      onChange={(value) =>
                        patch(service, { failTimes: value ?? 2 })
                      }
                    />
                  </Space>
                  <Button
                    type="primary"
                    loading={item.applying}
                    disabled={!item.online || !item.mode}
                    onClick={() => void apply(service)}
                  >
                    Áp dụng mode
                  </Button>
                </Space>
                {item.response !== undefined && (
                  <>
                    <Typography.Title level={5}>Response thật</Typography.Title>
                    <JsonBlock value={item.response} rows={6} />
                  </>
                )}
                <Typography.Title level={5}>Records response</Typography.Title>
                {item.records === undefined ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Chưa đọc được records"
                  />
                ) : (
                  <JsonBlock value={item.records} rows={8} />
                )}
              </Card>
            </Col>
          );
        })}
      </Row>
    </>
  );
}
