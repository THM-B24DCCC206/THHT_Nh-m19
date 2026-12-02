import { ReloadOutlined, SendOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Radio,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Typography,
} from "antd";
import { useMemo, useRef, useState } from "react";
import { errorDescription } from "../api/client";
import { middlewareApi } from "../api/middleware";
import { JsonBlock } from "../components/JsonBlock";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import { invalidEvent, uniqueEventId } from "../fixtures/events";
import type {
  EventResponse,
  EventType,
  HttpResult,
  IntegrationEvent,
} from "../types/api";

type FormValues = {
  event_type: EventType;
  student_id: string;
  student_name?: string;
  course_code: string;
  course_name?: string;
  credits?: number;
  tuition_fee?: number;
  amount_paid?: number;
  payment_method?: string;
  receipt_no?: string;
  reason?: string;
};

const defaults: FormValues = {
  event_type: "registration.created",
  student_id: "SV0001",
  student_name: "Nguyễn Văn An",
  course_code: "IT4010",
  course_name: "Nhập môn Tích hợp Hệ thống",
  credits: 3,
  tuition_fee: 1500000,
  amount_paid: 1500000,
  payment_method: "BANK_TRANSFER",
  receipt_no: "PT-UI-001",
  reason: "Sinh viên đổi lịch học phần",
};

const requiredText = (label: string) => [
  { required: true, whitespace: true, message: `${label} là trường bắt buộc.` },
];

function fromForm(values: FormValues, eventId: string): IntegrationEvent {
  const base = {
    event_id: eventId,
    event_type: values.event_type,
    timestamp: new Date().toISOString(),
  };
  if (values.event_type === "registration.created")
    return {
      ...base,
      payload: {
        student_id: values.student_id,
        student_name: values.student_name,
        course_code: values.course_code,
        course_name: values.course_name,
        credits: values.credits,
        tuition_fee: values.tuition_fee,
      },
    };
  if (values.event_type === "payment.completed")
    return {
      ...base,
      payload: {
        student_id: values.student_id,
        course_code: values.course_code,
        amount_paid: values.amount_paid,
        payment_method: values.payment_method,
        receipt_no: values.receipt_no,
      },
    };
  return {
    ...base,
    payload: {
      student_id: values.student_id,
      course_code: values.course_code,
      reason: values.reason,
    },
  };
}

export function ProducerPage() {
  const [form] = Form.useForm<FormValues>();
  const [values, setValues] = useState<FormValues>(defaults);
  const [eventId, setEventId] = useState(uniqueEventId());
  const [rawMode, setRawMode] = useState(false);
  const [raw, setRaw] = useState(JSON.stringify(invalidEvent(), null, 2));
  const [renewRawId, setRenewRawId] = useState(true);
  const [rawNotice, setRawNotice] = useState<string>();
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<HttpResult<EventResponse>>();
  const [error, setError] = useState<string>();
  const sendLock = useRef(false);
  const preview = useMemo(() => fromForm(values, eventId), [values, eventId]);

  function regenerateRawId() {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error("Raw JSON phải là object để cập nhật event_id.");
      const nextId = uniqueEventId("EVT-BAD");
      setRaw(JSON.stringify({ ...parsed, event_id: nextId }, null, 2));
      setRawNotice(`Đã tạo event_id mới: ${nextId}`);
    } catch (reason) {
      setRawNotice(
        `Không thay đổi raw message: ${reason instanceof Error ? reason.message : "JSON không hợp lệ."}`,
      );
    }
  }

  async function send() {
    if (sendLock.current) return;
    sendLock.current = true;
    setSending(true);
    setError(undefined);
    setResponse(undefined);
    setRawNotice(undefined);
    try {
      let request: IntegrationEvent | string;
      if (rawMode) {
        request = raw;
      } else {
        const validValues = await form.validateFields();
        request = fromForm(validValues, eventId);
      }

      const result = await middlewareApi.sendEvent(request);
      setResponse(result);
      if (!rawMode) {
        setEventId(uniqueEventId());
      } else if (renewRawId) {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const nextId = uniqueEventId("EVT-BAD");
            setRaw(JSON.stringify({ ...parsed, event_id: nextId }, null, 2));
            setRawNotice(
              `Request đã gửi giữ nguyên; editor đã chuẩn bị event_id mới: ${nextId}`,
            );
          } else {
            setRawNotice(
              "Request đã gửi giữ nguyên; raw message không phải object nên editor không tự đổi event_id.",
            );
          }
        } catch {
          setRawNotice(
            "Request malformed đã gửi giữ nguyên; editor không tự thay đổi vì JSON không parse được.",
          );
        }
      }
    } catch (reason) {
      const validation =
        typeof reason === "object" &&
        reason !== null &&
        "errorFields" in reason;
      setError(
        validation
          ? "Form chưa hợp lệ. Hãy sửa các trường được đánh dấu trước khi gửi."
          : errorDescription(reason),
      );
    } finally {
      sendLock.current = false;
      setSending(false);
    }
  }

  const eventType = values.event_type;
  return (
    <>
      <PageHeader
        title="Event Producer"
        description="Tạo và gửi sự kiện thật qua POST /api/events; HTTP 200 không đồng nghĩa mọi đích thành công."
        extra={
          <Space>
            <Typography.Text>Raw / malformed mode</Typography.Text>
            <Switch
              checked={rawMode}
              onChange={(checked) => {
                setRawMode(checked);
                setError(undefined);
                if (checked)
                  setRaw(
                    JSON.stringify(
                      invalidEvent(uniqueEventId("EVT-BAD")),
                      null,
                      2,
                    ),
                  );
              }}
            />
          </Space>
        }
      />
      {error && (
        <Alert
          type="error"
          showIcon
          title="Không gửi request"
          description={error}
          className="section-gap"
        />
      )}
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={12}>
          <Card
            title={rawMode ? "Raw JSON test" : "Dynamic event form"}
            extra={
              <Button
                icon={<ReloadOutlined />}
                onClick={() =>
                  rawMode ? regenerateRawId() : setEventId(uniqueEventId())
                }
              >
                Event ID mới
              </Button>
            }
          >
            {rawMode ? (
              <>
                <Alert
                  type="warning"
                  showIcon
                  title="Chế độ kiểm thử chủ động"
                  description="Nội dung được gửi nguyên trạng, kể cả JSON sai cú pháp. Middleware có thể lưu INVALID_FORMAT vào DLQ."
                />
                <Space
                  orientation="vertical"
                  className="full-width section-gap"
                >
                  <Radio.Group
                    value={renewRawId}
                    onChange={(event) =>
                      setRenewRawId(Boolean(event.target.value))
                    }
                    options={[
                      {
                        label: "Chuẩn bị ID mới sau khi gửi nếu parse được",
                        value: true,
                      },
                      {
                        label: "Cố ý giữ ID để kiểm thử duplicate",
                        value: false,
                      },
                    ]}
                  />
                  <JsonBlock value={raw} editable onChange={setRaw} rows={18} />
                  {rawNotice && (
                    <Alert
                      type="info"
                      showIcon
                      title="Event ID"
                      description={rawNotice}
                    />
                  )}
                </Space>
              </>
            ) : (
              <Form
                form={form}
                layout="vertical"
                initialValues={defaults}
                onValuesChange={(_, all) => setValues(all)}
              >
                <Form.Item
                  label="Event type"
                  name="event_type"
                  rules={[{ required: true }]}
                >
                  <Select
                    options={[
                      "registration.created",
                      "payment.completed",
                      "registration.cancelled",
                    ].map((value) => ({ value, label: value }))}
                  />
                </Form.Item>
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item
                      label="Student ID"
                      name="student_id"
                      rules={requiredText("Student ID")}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      label="Course code"
                      name="course_code"
                      rules={requiredText("Course code")}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                </Row>
                {eventType === "registration.created" && (
                  <>
                    <Form.Item label="Student name" name="student_name">
                      <Input />
                    </Form.Item>
                    <Form.Item label="Course name" name="course_name">
                      <Input />
                    </Form.Item>
                    <Row gutter={12}>
                      <Col span={12}>
                        <Form.Item label="Credits" name="credits">
                          <InputNumber min={0} className="full-width" />
                        </Form.Item>
                      </Col>
                      <Col span={12}>
                        <Form.Item
                          label="Tuition fee (>= 0)"
                          name="tuition_fee"
                          rules={[
                            {
                              required: true,
                              message: "Tuition fee là trường bắt buộc.",
                            },
                            {
                              type: "number",
                              min: 0,
                              message: "Tuition fee phải là số >= 0.",
                            },
                          ]}
                        >
                          <InputNumber className="full-width" />
                        </Form.Item>
                      </Col>
                    </Row>
                  </>
                )}
                {eventType === "payment.completed" && (
                  <>
                    <Form.Item
                      label="Amount paid (> 0)"
                      name="amount_paid"
                      rules={[
                        {
                          required: true,
                          message: "Amount paid là trường bắt buộc.",
                        },
                        {
                          type: "number",
                          min: 1,
                          message: "Amount paid phải là số > 0.",
                        },
                      ]}
                    >
                      <InputNumber className="full-width" />
                    </Form.Item>
                    <Form.Item label="Payment method" name="payment_method">
                      <Radio.Group
                        options={["BANK_TRANSFER", "CASH", "CARD"]}
                      />
                    </Form.Item>
                    <Form.Item label="Receipt no" name="receipt_no">
                      <Input />
                    </Form.Item>
                  </>
                )}
                {eventType === "registration.cancelled" && (
                  <Form.Item label="Reason" name="reason">
                    <Input.TextArea />
                  </Form.Item>
                )}
              </Form>
            )}
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={sending}
              block
              onClick={() => void send()}
            >
              Gửi sự kiện
            </Button>
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Request preview">
            <JsonBlock value={rawMode ? raw : preview} />
          </Card>
        </Col>
      </Row>
      <Card title="HTTP response inspector" className="section-gap">
        {!response ? (
          <Typography.Text type="secondary">
            Chưa có request nào được gửi trong phiên này.
          </Typography.Text>
        ) : (
          <>
            <Descriptions
              size="small"
              column={{ xs: 1, sm: 2, lg: 4 }}
              items={[
                {
                  key: "http",
                  label: "HTTP status",
                  children: response.httpStatus,
                },
                {
                  key: "overall",
                  label: "Nghiệp vụ",
                  children: (
                    <StatusTag
                      value={
                        response.data.overall_status ??
                        response.data.error ??
                        "UNKNOWN"
                      }
                    />
                  ),
                },
                {
                  key: "rule",
                  label: "Rule matched",
                  children: response.data.rule_matched ?? "—",
                },
                {
                  key: "latency",
                  label: "Thời gian client đo",
                  children: `${response.durationMs} ms`,
                },
              ]}
            />
            {response.data.overall_status === "PARTIAL_DLQ" && (
              <Alert
                className="section-gap"
                type="warning"
                showIcon
                title="Chỉ thành công một phần"
                description="HTTP 200 chỉ xác nhận Middleware xử lý xong; ít nhất một destination đã thất bại và vào DLQ."
              />
            )}
            {response.data.message && (
              <Alert
                className="section-gap"
                type={response.httpStatus >= 400 ? "error" : "info"}
                showIcon
                title={response.data.error ?? "Backend message"}
                description={response.data.message}
              />
            )}
            <Table
              size="small"
              rowKey="destination"
              pagination={false}
              dataSource={response.data.results ?? []}
              className="section-gap"
              columns={[
                { title: "Destination", dataIndex: "destination" },
                {
                  title: "Status",
                  dataIndex: "status",
                  render: (value: string) => <StatusTag value={value} />,
                },
                { title: "Attempts", dataIndex: "attempts" },
                {
                  title: "HTTP",
                  dataIndex: "http_status",
                  render: (value: number | null) => value ?? "—",
                },
                {
                  title: "Error",
                  dataIndex: "error_message",
                  render: (value: string | null) => value ?? "—",
                },
              ]}
            />
            <JsonBlock value={response.data} />
          </>
        )}
      </Card>
    </>
  );
}
