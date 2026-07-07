import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  screenName: string;
  onReset: () => void;
}

interface State {
  hasError: boolean;
}

/**
 * Error boundary that catches any runtime error inside a screen and shows
 * a friendly recovery UI instead of a permanent white screen.
 * Must be a class component — React only supports error boundaries as classes.
 */
export default class ScreenErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[ScreenErrorBoundary:${this.props.screenName}]`, error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-5 px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
          <AlertTriangle size={30} />
        </div>
        <div className="space-y-1">
          <h2 className="font-black text-lg text-slate-900 dark:text-white">
            Schermata non disponibile
          </h2>
          <p className="text-sm opacity-40 leading-relaxed">
            Si è verificato un errore imprevisto.<br />
            Ricarica la schermata per continuare.
          </p>
        </div>
        <button
          onClick={() => {
            this.setState({ hasError: false });
            this.props.onReset();
          }}
          className="flex items-center space-x-2 px-6 py-3 bg-emerald-500 text-white rounded-xl font-black text-sm shadow-lg active:scale-95 transition-all"
        >
          <RefreshCw size={16} />
          <span>Ricarica</span>
        </button>
      </div>
    );
  }
}
