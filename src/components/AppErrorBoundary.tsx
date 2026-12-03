import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ErrorScreen } from "@/components/ErrorScreen";

interface BoundaryProps {
  children: ReactNode;
  /** 이 값이 바뀌면(다른 화면으로 이동하면) 오류 상태를 풀고 다시 그린다. */
  resetKey: string;
}

interface BoundaryState {
  error: unknown;
  hasError: boolean;
}

/**
 * 렌더링 중 예외가 나면 흰 화면 대신 기존 ErrorScreen(홈으로 버튼)을 보여 준다.
 */
class ErrorBoundaryInner extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, hasError: false };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { error, hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(
      "Unhandled render error:",
      error instanceof Error ? error.message : String(error),
      info.componentStack,
    );
  }

  componentDidUpdate(prevProps: BoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null, hasError: false });
    }
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return <ErrorScreen variant="generic" error={this.state.error} />;
    }
    return this.props.children;
  }
}

export function AppErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  return <ErrorBoundaryInner resetKey={location.pathname}>{children}</ErrorBoundaryInner>;
}

export default AppErrorBoundary;
