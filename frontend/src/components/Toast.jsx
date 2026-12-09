import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function Toast({ toast, onDismiss, duration = 5000 }) {
  useEffect(() => {
    if (!toast || !duration) return;
    const timer = setTimeout(() => {
      onDismiss?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [toast, duration, onDismiss]);

  if (!toast) return null;

  const isSuccess = toast.type === 'success';

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100%-2.5rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-3.5 flex items-start gap-3">
      <div
        className={`p-1.5 rounded-lg shrink-0 ${
          isSuccess
            ? 'bg-emerald-500/15 text-emerald-400'
            : 'bg-red-500/15 text-red-400'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="w-4 h-4" />
        ) : (
          <AlertCircle className="w-4 h-4" />
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-0.5">
        {toast.title && (
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {toast.title}
          </p>
        )}
        <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
          {toast.text}
        </p>
        {toast.detail && (
          <p className="text-[11px] font-mono text-red-400 break-words pt-0.5">
            {toast.detail}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition shrink-0"
        title="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
