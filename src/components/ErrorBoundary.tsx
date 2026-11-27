import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || '예기치 않은 오류가 발생했습니다.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught ErrorBoundary error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F7F4] text-[#1C1E1C] flex items-center justify-center px-6 py-16">
          <div className="max-w-md w-full bg-white border border-[#E4E1DA] rounded-2xl p-8 text-center">
            <p className="text-xs font-medium text-[#5A625B] mb-2">일시적인 연결 오류</p>
            <h2 className="text-2xl font-bold text-[#1C1E1C] mb-3">
              화면을 불러오는 중 문제가 생겼어요
            </h2>
            <p className="text-sm text-[#5A625B] mb-6 leading-relaxed">
              잠시 후 다시 시도해 주세요. 작성하던 익명 세션은 브라우저에 안전하게 남아 있습니다.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#1F5E52] text-white text-sm font-medium hover:bg-[#16463D] transition-colors cursor-pointer"
            >
              페이지 새로고침
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
