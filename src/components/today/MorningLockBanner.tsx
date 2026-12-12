import { Check, Lock } from 'lucide-react';
import { offsetDateISO, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function MorningLockBanner() {
  const today = todayISO();
  const yesterday = offsetDateISO(today, -1);
  const yesterdayLock = useDayPulseStore((s) => s.debriefsByDate[yesterday]?.tomorrowLock || '');
  const doneToday = useDayPulseStore((s) => Boolean(s.morningLockDoneByDate[today]));
  const completeMorningLock = useDayPulseStore((s) => s.completeMorningLock);

  if (!yesterdayLock || doneToday) return null;

  return (
    <div className="rounded-2xl p-3.5 bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 animate-tab-in">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300">
          <Lock className="w-3 h-3" />
          First 10 Minutes Locked Last Night
        </div>
        <p className="text-xs text-zinc-100 mt-0.5 leading-snug">{yesterdayLock}</p>
      </div>
      <button
        type="button"
        onClick={completeMorningLock}
        className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
      >
        <Check className="w-3.5 h-3.5" />
        Done
      </button>
    </div>
  );
}
