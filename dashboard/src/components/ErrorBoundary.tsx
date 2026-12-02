import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button, Result } from "antd";

interface Props {
  children: ReactNode;
}
interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Dashboard render error", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Result
          status="error"
          title="Giao diện gặp lỗi"
          subTitle="Hãy tải lại trang. Nếu lỗi tiếp diễn, kiểm tra console trình duyệt."
          extra={
            <Button onClick={() => window.location.reload()}>Tải lại</Button>
          }
        />
      );
    }
    return this.props.children;
  }
}
