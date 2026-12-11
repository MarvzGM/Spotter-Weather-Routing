// CrashGuard (plan T6a): an error boundary around every page. A render error shows plain words and a reload button
// instead of a blank screen, and is logged (message only — never props or user text).
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { PageFrame } from '../shared/ui';
import { logger } from './logger';

interface Props { children: ReactNode }
interface State { crashed: boolean }

export class CrashGuard extends Component<Props, State> {
  override state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    logger().error('page crashed', { message: error.message, where: info.componentStack?.split('\n')[1]?.trim() ?? '' });
  }

  override render(): ReactNode {
    if (!this.state.crashed) return this.props.children;
    return (
      <PageFrame
        state="failed"
        failedWords="Something broke on this page. Reloading usually fixes it."
        onRetry={() => window.location.reload()}
      />
    );
  }
}
