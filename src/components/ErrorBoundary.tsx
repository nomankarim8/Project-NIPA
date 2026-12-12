import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  declare readonly props: ErrorBoundaryProps;
  state: ErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = error.message || "Unexpected application error.";
    try {
      const parsed = JSON.parse(display);
      if (parsed?.error) {
        display = `Sync error (${parsed.operationType || "operation"}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application ErrorBoundary caught:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-[100dvh] w-screen bg-[#02080b] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0a1017] border border-red-500/35 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h1 className="text-lg font-semibold text-red-200">
              Nipa encountered an issue
            </h1>
            <p className="text-sm text-white/75 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-sm font-medium transition-colors"
            >
              Reload Assistant
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
