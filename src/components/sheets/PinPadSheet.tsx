import { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

export function PinPadSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const unlockStealthWithPin = useDayPulseStore((s) => s.unlockStealthWithPin);

  const open = sheet.type === 'pin';
  const [buf, setBuf] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (open) {
      setBuf('');
      setError(false);
    }
  }, [open]);

  const handleKey = (key: (typeof KEYS)[number]) => {
    setError(false);
    if (key === 'clear') {
      setBuf('');
      return;
    }
    if (key === 'back') {
      setBuf((b) => b.slice(0, -1));
      return;
    }
    if (buf.length >= 4) return;
    const next = buf + key;
    setBuf(next);
    if (next.length === 4) {
      const ok = unlockStealthWithPin(next);
      if (!ok) {
        setError(true);
        setTimeout(() => setBuf(''), 250);
      }
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title="Unlock Stealth Vault"
      subtitle="Enter your 4-digit PIN to reveal unmasked habit labels."
      maxWidthClass="sm:max-w-xs"
    >
      <div className="space-y-4">
        <div className="flex justify-center gap-3 py-1">
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border transition-all ${
                idx < buf.length
                  ? 'bg-emerald-400 border-emerald-400 scale-110'
                  : 'border-zinc-600 bg-[#09090b]'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="text-center text-xs font-semibold text-rose-400">
            Incorrect PIN — try again
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleKey(k)}
              className="h-12 rounded-2xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-sm font-mono font-bold text-white flex items-center justify-center spring-transition active:scale-95 cursor-pointer"
            >
              {k === 'clear' ? (
                <span className="text-[11px] font-sans text-zinc-400">Clear</span>
              ) : k === 'back' ? (
                <Delete className="w-4 h-4 text-zinc-400" />
              ) : (
                k
              )}
            </button>
          ))}
        </div>
      </div>
    </BottomSheet>
  );
}
