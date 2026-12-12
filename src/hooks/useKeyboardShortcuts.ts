import { useEffect } from 'react';
import { useDayPulseStore } from '../store/useDayPulseStore';

export function useKeyboardShortcuts() {
  const requestToggleStealth = useDayPulseStore((s) => s.requestToggleStealth);
  const undoLast = useDayPulseStore((s) => s.undoLast);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase() || '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoLast();
        return;
      }
      if (!e.metaKey && !e.ctrlKey && (e.key === 'h' || e.key === 'H')) {
        requestToggleStealth();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [requestToggleStealth, undoLast]);
}
