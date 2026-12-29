import { AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ToastContainer() {
  const { toasts } = useApp();

  const colors = {
    success: 'border-emerald-500/40 bg-emerald-500/90 text-white',
    info: 'border-indigo-500/40 bg-indigo-500/90 text-white',
    warning: 'border-amber-500/40 bg-amber-500/90 text-white',
    error: 'border-rose-500/40 bg-rose-500/90 text-white',
  };

  return (
    <div className="fixed top-[calc(62px+var(--safe-top))] desk:top-6 right-3 sm:right-4 z-[70] space-y-2 max-w-[calc(100vw-24px)] sm:max-w-xs w-full pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto px-4 py-3 rounded-2xl shadow-lg backdrop-blur-md border text-xs font-medium flex items-center gap-2 view-enter ${colors[t.type]}`}
        >
          {t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 shrink-0" />
          )}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
