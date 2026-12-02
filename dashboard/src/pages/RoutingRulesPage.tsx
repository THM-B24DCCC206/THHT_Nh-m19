import { ReloadOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Empty,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import { errorDescription, toApiError } from "../api/client";
import { middlewareApi } from "../api/middleware";
import { PageHeader } from "../components/PageHeader";
import type { RoutingCondition, RoutingRulesResponse } from "../types/api";

const operators: Record<RoutingCondition["operator"], string> = {
  eq: "==",
  ne: "!=",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};
function conditionText(condition: RoutingCondition | null) {
  return condition
    ? `${condition.field} ${operators[condition.operator]} ${JSON.stringify(condition.value)}`
    : "Mặc định (luôn khớp event_type)";
}

export function RoutingRulesPage() {
  const [data, setData] = useState<RoutingRulesResponse>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      setData(await middlewareApi.routingRules(signal));
      setError(undefined);
    } catch (reason) {
      if (toApiError(reason).kind !== "cancelled") {
        setError(errorDescription(reason));
        setData(undefined);
      }
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void load(controller.signal));
    return () => controller.abort();
  }, [load]);
  return (
    <>
      <PageHeader
        title="Routing Rules"
        description="R1–R4 đến trực tiếp từ routing_rules.json qua API; R5 là nhánh validator riêng."
        extra={
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => void load()}
          >
            Làm mới
          </Button>
        }
      />
      {error && (
        <Alert
          type="error"
          showIcon
          title="Không đọc được routing rules"
          description={error}
        />
      )}
      <Card title="Luồng quyết định" className="section-gap">
        <div className="routing-flow">
          <Tag color="processing">Incoming event</Tag>
          <span>→</span>
          <Tag>Schema Validator</Tag>
          <span>→ hợp lệ →</span>
          <Tag color="cyan">R1–R4 Router</Tag>
          <span>→</span>
          <Tag>Endpoint Adapters</Tag>
          <span>→</span>
          <Tag color="success">Targets</Tag>
          <span className="flow-break">↘ không hợp lệ (R5)</span>
          <Tag color="error">DLQ · 0 lần gửi · HTTP 400</Tag>
        </div>
      </Card>
      <Card className="section-gap" title="Bảng luật thực tế">
        {data && (
          <Descriptions
            size="small"
            items={[
              { key: "version", label: "Version", children: data.version },
              {
                key: "description",
                label: "Mô tả",
                children: data.description,
              },
            ]}
          />
        )}
        <Table
          className="section-gap"
          loading={loading}
          rowKey="rule_id"
          pagination={false}
          dataSource={data?.rules ?? []}
          locale={{ emptyText: <Empty description="Không có dữ liệu luật" /> }}
          scroll={{ x: 900 }}
          columns={[
            {
              title: "Rule",
              dataIndex: "rule_id",
              render: (value: string) => <Tag color="cyan">{value}</Tag>,
            },
            {
              title: "Event type",
              dataIndex: "event_type",
              render: (value: string) => (
                <Typography.Text code>{value}</Typography.Text>
              ),
            },
            {
              title: "Condition",
              dataIndex: "condition",
              render: conditionText,
            },
            {
              title: "Destinations",
              dataIndex: "destinations",
              render: (values: string[]) => (
                <Space wrap>
                  {values.map((value) => (
                    <Tag key={value}>{value}</Tag>
                  ))}
                </Space>
              ),
            },
            { title: "Description", dataIndex: "description" },
          ]}
        />
      </Card>
      <Card
        className="section-gap"
        title={
          <Space>
            <Tag color="error">R5 · SYSTEM VALIDATION</Tag>
            <span>Nhánh lỗi schema</span>
          </Space>
        }
      >
        <Alert
          type="error"
          showIcon
          title="R5 không phải bản ghi do GET /api/routing-rules trả về"
          description="engine.py áp dụng R5 khi JSON hỏng, thiếu field hoặc event_type không hợp lệ: không gửi tới dịch vụ đích (attempt=0), lưu thẳng DLQ và trả HTTP 400."
        />
      </Card>
    </>
  );
}
