import { Button, Result } from "antd";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <Result
      status="404"
      title="404"
      subTitle="Không tìm thấy trang."
      extra={
        <Link to="/overview">
          <Button type="primary">Về tổng quan</Button>
        </Link>
      }
    />
  );
}
