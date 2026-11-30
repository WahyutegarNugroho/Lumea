import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackMessage?: string;
  lang?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const ERRORS: Record<string, { title: string; desc: string; btn: string }> = {
        en: {
          title: 'Something went wrong',
          desc: 'Sorry, this component encountered a problem. Please refresh the page.',
          btn: 'Reload Tool',
        },
        id: {
          title: 'Terjadi Kesalahan',
          desc: 'Maaf, komponen ini mengalami masalah. Silakan muat ulang halaman.',
          btn: 'Muat Ulang',
        },
        es: {
          title: 'Ocurrió un Error',
          desc: 'Lo sentimos, este componente encontró un problema. Por favor recarga la página.',
          btn: 'Recargar',
        },
      };
      const lang = this.props.lang as string;
      const error = ERRORS[lang] || ERRORS.en;
      const { title, desc: defaultDesc, btn: buttonText } = error;

      return (
        <div className="w-full rounded-[28px] bg-m3-error-container text-m3-on-error-container p-8 flex flex-col items-center justify-center text-center space-y-4 min-h-[280px]">
          <div className="w-16 h-16 bg-m3-surface-lowest/80 text-m3-error shrink-0 flex items-center justify-center rounded-2xl">
            <AlertCircle size={32} />
          </div>
          <h3 className="text-xl font-bold font-outfit">{title}</h3>
          <p className="opacity-90 max-w-sm text-sm leading-relaxed">
            {this.props.fallbackMessage || defaultDesc}
          </p>
          {this.state.error && process.env.NODE_ENV === 'development' && (
            <div className="mt-3 p-4 bg-m3-surface-lowest/60 rounded-2xl text-left w-full overflow-auto max-h-[150px]">
              <pre className="text-xs font-mono">{this.state.error.message}</pre>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
            className="mt-4 inline-flex items-center gap-2 px-6 py-3 min-h-[44px] bg-m3-error text-m3-on-error font-semibold rounded-full hover:opacity-92 transition-opacity cursor-pointer"
          >
            <RefreshCw size={17} />
            <span>{buttonText}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
