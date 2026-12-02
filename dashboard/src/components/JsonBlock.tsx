import { Button, Input, Space, Typography } from "antd";

export function JsonBlock({
  value,
  editable = false,
  onChange,
  rows = 12,
}: {
  value: unknown;
  editable?: boolean;
  onChange?: (value: string) => void;
  rows?: number;
}) {
  const text =
    typeof value === "string" ? value : JSON.stringify(value, null, 2);
  if (editable) {
    return (
      <Space orientation="vertical" className="full-width">
        <Input.TextArea
          className="json-editor"
          value={text}
          rows={rows}
          spellCheck={false}
          onChange={(event) => onChange?.(event.target.value)}
        />
        <Button
          size="small"
          onClick={() => {
            try {
              onChange?.(JSON.stringify(JSON.parse(text), null, 2));
            } catch {
              /* validation is shown by the owner */
            }
          }}
        >
          Format JSON
        </Button>
      </Space>
    );
  }
  return (
    <Typography.Paragraph className="json-block" copyable>
      <pre>{text}</pre>
    </Typography.Paragraph>
  );
}
