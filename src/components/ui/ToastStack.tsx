import { useEffect } from 'react';
import { useDayPulseStore } from '../../store/useDayPulseStore';

const TONE_CLASSES = {
  info: 'bg-[#18181d] border-zinc-700 text-zinc-100',
  success: 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100',
  warn: 'bg-amber-950/95 border-amber-500/40 text-amber-100',
  danger: 'bg-rose-950/95 border-rose-500/40 text-rose-100',
} as const;

export function ToastStack() {
  const toasts = useDayPulseStore((s) => s.toasts);
  const dismissToast = useDayPulseStore((s) => s.dismissToast);

  useEffect(() => {
    if (toasts.length === 0) return;
    const latest = toasts[toasts.length - 1];
    const timer = setTimeout(() => dismissToast(latest.id), 2700);
    return () => clearTimeout(timer);
  }, [toasts, dismissToast]);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-50 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => dismissToast(t.id)}
          className={`pointer-events-auto px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-md animate-sheet-up cursor-pointer ${TONE_CLASSES[t.tone]}`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
