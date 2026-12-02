import type { ReactNode } from "react";
import { Space, Typography } from "antd";

export function PageHeader({
  title,
  description,
  extra,
}: {
  title: string;
  description: string;
  extra?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <Typography.Title level={2}>{title}</Typography.Title>
        <Typography.Text type="secondary">{description}</Typography.Text>
      </div>
      {extra && <Space wrap>{extra}</Space>}
    </div>
  );
}
