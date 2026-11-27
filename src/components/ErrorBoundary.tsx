import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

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
    return {
      hasError: true,
      message: error.message || 'Ocurrió un error inesperado en la aplicación.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed?.error) {
          friendly = `Error de permisos o conexión (${parsed.operationType ?? 'operación'}): ${parsed.error}`;
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#F6F7F8] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-black/10 rounded-xl p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-200 mx-auto flex items-center justify-center text-red-600">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="font-display text-lg font-bold text-[#121417]">
              No se pudo completar la operación
            </h1>
            <p className="text-xs text-[#5A6169] leading-relaxed break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Recargar aplicación</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
