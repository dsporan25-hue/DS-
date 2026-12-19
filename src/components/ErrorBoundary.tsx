import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMsg = error?.message || 'Unexpected error occurred.';
    try {
      const parsed = JSON.parse(displayMsg) as { error?: string; operationType?: string };
      if (parsed?.error) {
        displayMsg = `${parsed.operationType ? `${parsed.operationType}: ` : ''}${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message: displayMsg };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#07070A] p-6 text-white">
          <div className="w-full max-w-md rounded-3xl border border-[#252734] bg-[#13141B] p-6 text-center">
            <h1 className="font-display text-3xl font-bold text-white">
              PORAN <span className="text-[#FF2D46]">STORY AI</span>
            </h1>
            <p className="font-story mt-3 text-sm text-neutral-300">
              একটি সাময়িক সমস্যা হয়েছে। আপনার লোকাল গল্পগুলো নিরাপদ আছে।
            </p>
            <p className="mt-2 break-words rounded-xl bg-[#07070A] p-3 font-mono text-[11px] text-neutral-400">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              অ্যাপ পুনরায় চালু করুন / Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
