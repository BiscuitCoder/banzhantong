import { Component, type ErrorInfo, type ReactNode } from 'react';
import { HealthRepairModal } from './HealthRepairModal';

type State = {
  error: Error | null;
  healthOpen: boolean;
};

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, healthOpen: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI crash:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="bzt recovery-screen" role="alert">
        <div className="recovery-card">
          <h1>应用遇到异常，暂时无法正常显示</h1>
          <p className="muted-copy">
            可能是某张异常图片、损坏缓存或失效的本地记录导致的。你可以先运行「自检与修复」（不会删除外部原图），修复后重新加载即可进入。
          </p>
          <pre className="recovery-error">{this.state.error.message || String(this.state.error)}</pre>
          <div className="actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => this.setState({ healthOpen: true })}
            >
              启动自检与修复
            </button>
            <button
              type="button"
              className="quiet-button"
              onClick={() => window.location.reload()}
            >
              重新加载应用
            </button>
          </div>
        </div>
        {this.state.healthOpen && (
          <HealthRepairModal
            emergency
            onDismiss={() => this.setState({ healthOpen: false })}
          />
        )}
      </div>
    );
  }
}
