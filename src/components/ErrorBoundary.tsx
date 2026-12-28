import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application error:', error, info);
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#161412] px-6 text-[#FAF9F6]">
          <div className="max-w-md w-full rounded-2xl bg-[#FCFBF8] text-[#1C1917] p-8 shadow-2xl text-center">
            <h1 className="font-display text-2xl font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#57534E]">
              Please refresh the page to open the birthday letter again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 rounded-full bg-[#C83E4D] hover:bg-[#AE303E] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
