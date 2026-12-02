import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  MinusCircleOutlined,
  SyncOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { Tag } from "antd";

const success = new Set([
  "OK",
  "ONLINE",
  "SUCCESS",
  "DELIVERED",
  "REPLAYED_SUCCESS",
  "PASS",
  "NORMAL",
]);
const warning = new Set([
  "RETRYING",
  "PARTIAL_DLQ",
  "PENDING",
  "BLOCKED",
  "TRANSIENT_FAIL",
]);
const error = new Set([
  "OFFLINE",
  "FAILED_TO_DLQ",
  "SENT_TO_DLQ",
  "INVALID_FORMAT",
  "INVALID",
  "NON_RETRYABLE",
  "MAX_RETRY_EXCEEDED",
  "MAX_RETRY",
  "REPLAY_FAILED",
  "FAIL",
  "PERSISTENT_FAIL",
]);

export function StatusTag({ value }: { value: string }) {
  if (success.has(value))
    return (
      <Tag color="success" icon={<CheckCircleOutlined />}>
        {value}
      </Tag>
    );
  if (warning.has(value))
    return (
      <Tag color="warning" icon={<SyncOutlined spin={value === "RETRYING"} />}>
        {value}
      </Tag>
    );
  if (error.has(value))
    return (
      <Tag
        color="error"
        icon={
          value.includes("DLQ") ? <WarningOutlined /> : <CloseCircleOutlined />
        }
      >
        {value}
      </Tag>
    );
  if (value === "UNKNOWN" || value === "NOT_RUN" || value === "UNVERIFIED")
    return <Tag icon={<MinusCircleOutlined />}>{value}</Tag>;
  return (
    <Tag color="processing" icon={<ExclamationCircleOutlined />}>
      {value}
    </Tag>
  );
}
