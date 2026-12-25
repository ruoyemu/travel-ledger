import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isCapacitorNative } from '../utils/format';
import { resetNativeToBuiltinBundle } from '../utils/appUpdater';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  resetting: boolean;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
    resetting: false,
  };

  static getDerivedStateFromError(error: Error): Partial<State> {
    const raw = error?.message || String(error || '未知错误');
    return {
      hasError: true,
      errorMessage: raw.slice(0, 200),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AppErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetBuiltin = async () => {
    this.setState({ resetting: true });
    const ok = await resetNativeToBuiltinBundle();
    if (!ok) {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const native = isCapacitorNative();

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          backgroundColor: '#f3efe7',
          color: '#282622',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          fontFamily: '"PingFang SC", "HarmonyOS Sans SC", "MiSans", -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '380px',
            backgroundColor: '#fefcf7',
            border: '1px solid rgba(180, 168, 150, 0.35)',
            borderRadius: '20px',
            padding: '24px 20px',
            boxShadow: '0 10px 30px rgba(40, 38, 34, 0.08)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: 'linear-gradient(140deg, #1d1a29 0%, #302847 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#f9ebd0',
                flexShrink: 0,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 32 32" fill="none">
                <path
                  d="M16 4.2 L18.45 13.55 L27.8 16 L18.45 18.45 L16 27.8 L13.55 18.45 L4.2 16 L13.55 13.55 Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <h1 style={{ margin: 0, fontSize: '17px', fontWeight: 600 }}>页面加载遇到一点状况</h1>
          </div>

          <p style={{ margin: '0 0 18px', fontSize: '13px', lineHeight: 1.6, color: '#6b6459' }}>
            您的本地账本数据依然安全保存在设备上。请尝试重新加载页面
            {native ? '，或回退到安装包内置版本。' : '。'}
          </p>

          {this.state.errorMessage && (
            <div
              style={{
                marginBottom: '18px',
                padding: '10px 12px',
                borderRadius: '10px',
                backgroundColor: 'rgba(180, 168, 150, 0.14)',
                fontSize: '12px',
                lineHeight: 1.5,
                color: '#5a5349',
                wordBreak: 'break-word',
              }}
            >
              {this.state.errorMessage}
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                flex: '1 1 120px',
                height: '40px',
                borderRadius: '12px',
                border: 'none',
                backgroundColor: '#a84d31',
                color: '#fff',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              重新加载
            </button>
            {native && (
              <button
                type="button"
                disabled={this.state.resetting}
                onClick={() => void this.handleResetBuiltin()}
                style={{
                  flex: '1 1 120px',
                  height: '40px',
                  borderRadius: '12px',
                  border: '1px solid rgba(168, 77, 49, 0.35)',
                  backgroundColor: 'transparent',
                  color: '#a84d31',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: this.state.resetting ? 'wait' : 'pointer',
                  opacity: this.state.resetting ? 0.6 : 1,
                }}
              >
                {this.state.resetting ? '正在回退…' : '回退内置版本'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
