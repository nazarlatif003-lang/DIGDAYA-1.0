import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatFriendlyFirebaseError(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.includes('Quota exceeded')) {
        return 'Kuota harian Firestore telah tercapai. Kuota akan direset otomatis setiap tengah malam waktu Pasifik.';
      }
      if (
        parsed.error.includes('Missing or insufficient permissions') ||
        parsed.error.includes('PERMISSION_DENIED')
      ) {
        return `Akses Firestore ditolak pada operasi "${parsed.operationType || 'write'}" (${
          parsed.path || '-'
        }). Pastikan aturan keamanan Firestore telah terpasang dengan benar.`;
      }
      return parsed.error;
    }
  } catch {
    // Bukan JSON FirestoreErrorInfo
  }
  return raw || 'Terjadi gangguan sinkronisasi data dengan Firebase.';
}

export class FirebaseErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan aplikasi.',
    };
  }

  render() {
    if (this.state.hasError) {
      const friendly = formatFriendlyFirebaseError(this.state.message);
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 shadow-sm text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-700">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
              Gangguan Koneksi Database
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{friendly}</p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                <RefreshCw className="h-4 w-4" />
                Muat Ulang Aplikasi
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
