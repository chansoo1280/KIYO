import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ErrorScreen } from "@/components/ErrorScreen";
import { recordError } from "@/errorLog";
import { devLog } from "@/utils/devLog";

interface BoundaryProps {
  children: ReactNode;
  resetKey: string;
}

interface BoundaryState {
  error: unknown;
  hasError: boolean;
}

class ErrorBoundaryInner extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, hasError: false };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { error, hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    recordError(error, "render");
    devLog.error(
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
