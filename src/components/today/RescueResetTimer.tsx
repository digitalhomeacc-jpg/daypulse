import { useEffect, useState } from 'react';
import { CheckCircle2, Play, Square } from 'lucide-react';
import { RESCUE_STEPS } from '../../data/constants';
import { formatClockSec } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

const TOTAL_SECS = 300;

export function RescueResetTimer() {
  const rescueRunning = useDayPulseStore((s) => s.rescueRunning);
  const rescueStartedAt = useDayPulseStore((s) => s.rescueStartedAt);
  const startRescueTimer = useDayPulseStore((s) => s.startRescueTimer);
  const stopRescueTimer = useDayPulseStore((s) => s.stopRescueTimer);
  const finishRescueReset = useDayPulseStore((s) => s.finishRescueReset);

  const [secsLeft, setSecsLeft] = useState(TOTAL_SECS);

  useEffect(() => {
    if (!rescueRunning || !rescueStartedAt) {
      setSecsLeft(TOTAL_SECS);
      return;
    }
    const tick = () => {
      const elapsed = Math.floor((Date.now() - rescueStartedAt) / 1000);
      const rem = Math.max(0, TOTAL_SECS - elapsed);
      setSecsLeft(rem);
      if (rem <= 0) {
        finishRescueReset();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [rescueRunning, rescueStartedAt, finishRescueReset]);

  const stepIdx = Math.min(4, Math.floor((TOTAL_SECS - secsLeft) / 60));
  const step = RESCUE_STEPS[stepIdx];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (rescueRunning ? stopRescueTimer() : startRescueTimer())}
          className={`flex-1 py-2.5 px-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 spring-transition active:scale-[0.98] cursor-pointer ${
            rescueRunning
              ? 'bg-rose-500/15 border border-rose-500/35 text-rose-200'
              : 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300'
          }`}
        >
          {rescueRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{rescueRunning ? 'Stop 5-Min Reset' : '5-Min Get-Up Reset'}</span>
        </button>
      </div>

      {rescueRunning && (
        <div className="p-3.5 rounded-xl bg-[#09090b] border border-emerald-500/35 space-y-2.5 animate-sheet-up">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
              Minute {stepIdx + 1} of 5
            </span>
            <span className="text-lg font-mono font-bold text-white tabular-nums">
              {formatClockSec(secsLeft)}
            </span>
          </div>
          <div>
            <div className="text-xs font-semibold text-white">{step.title}</div>
            <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">{step.sub}</p>
          </div>
          <button
            type="button"
            onClick={finishRescueReset}
            className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 spring-transition active:scale-[0.98] cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Done Early · Check Off Bed, Brush &amp; Room
          </button>
        </div>
      )}
    </div>
  );
}
