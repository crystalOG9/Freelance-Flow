import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary]', error, info);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return typeof this.props.fallback === 'function'
          ? this.props.fallback(this.state.error, this.handleReset)
          : this.props.fallback;
      }

      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6 bg-[var(--ff-stone)]">
          <div className="ff-card rounded-2xl max-w-md w-full p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-[var(--ff-danger-bg)] border border-[var(--ff-danger-border)] flex items-center justify-center mx-auto text-[var(--ff-danger)]">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[var(--ff-graphite)]">
                {this.props.title || 'Something went wrong'}
              </h2>
              <p className="text-xs text-[var(--ff-graphite-muted)] leading-relaxed">
                {this.state.error?.message || 'An unexpected rendering issue interrupted this view.'}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="ff-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
