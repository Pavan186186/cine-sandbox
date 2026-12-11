import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface State {
  hasError: boolean;
}

export class WebGLErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full bg-[#15171D] flex flex-col items-center justify-center p-4 text-center gap-2">
          <AlertTriangle className="w-6 h-6 text-[#F97316]" />
          <div className="text-xs font-semibold text-[#F8FAFC]">
            Viewfinder GPU Context Interrupted
          </div>
          <button
            onClick={() => this.setState({ hasError: false })}
            className="px-3 py-1 rounded-lg bg-[#38BDF8] text-[#082F49] text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reload Monitor
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
