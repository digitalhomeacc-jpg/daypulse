import { useEffect } from 'react';
import { Undo2 } from 'lucide-react';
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
  const undoById = useDayPulseStore((s) => s.undoById);
  const undoStack = useDayPulseStore((s) => s.undoStack);

  useEffect(() => {
    if (toasts.length === 0) return;
    const latest = toasts[toasts.length - 1];
    const hasUndo = Boolean(latest.undoId && undoStack.some((u) => u.id === latest.undoId));
    const timer = setTimeout(() => dismissToast(latest.id), hasUndo ? 5000 : 2700);
    return () => clearTimeout(timer);
  }, [toasts, undoStack, dismissToast]);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-4 sm:w-84 z-[70] flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const canUndo = Boolean(t.undoId && undoStack.some((u) => u.id === t.undoId));
        return (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-md animate-sheet-up flex items-center justify-between gap-2.5 cursor-pointer ${TONE_CLASSES[t.tone]}`}
          >
            <span className="min-w-0 leading-snug">{t.message}</span>
            {canUndo && t.undoId && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  undoById(t.undoId!);
                  dismissToast(t.id);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                Undo
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
