import { useEffect, useState } from 'react';
import { Link2, Square, Trash2 } from 'lucide-react';
import { catDisplayName } from '../../lib/analytics';
import { playSoftChime } from '../../lib/audio';
import { formatClockSec } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { CategoryIcon } from '../ui/CategoryIcon';

const SPRINT_PRESETS = [0, 25, 50, 90] as const;

export function LiveTimerCard() {
  const activeSession = useDayPulseStore((s) => s.activeSession);
  const categories = useDayPulseStore((s) => s.categories);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const setSprintMins = useDayPulseStore((s) => s.setSprintMins);
  const stopAndSaveLive = useDayPulseStore((s) => s.stopAndSaveLive);
  const discardLive = useDayPulseStore((s) => s.discardLive);
  const openSheet = useDayPulseStore((s) => s.openSheet);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [chimeFiredFor, setChimeFiredFor] = useState<number | null>(null);

  useEffect(() => {
    if (!activeSession) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  useEffect(() => {
    if (!activeSession?.sprintEndTs) return;
    if (nowMs >= activeSession.sprintEndTs && chimeFiredFor !== activeSession.sprintEndTs) {
      setChimeFiredFor(activeSession.sprintEndTs);
      playSoftChime();
      pushToast('Focus Sprint complete! Wrap up or keep rolling.', 'success');
    }
  }, [nowMs, activeSession?.sprintEndTs, chimeFiredFor, pushToast]);

  if (!activeSession) {
    return (
      <section className="panel rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
            <span className="w-2 h-2 rounded-full bg-zinc-600" />
            Ready to map
          </div>
          <h2 className="text-sm font-bold text-white mt-0.5">Tap any activity tile below</h2>
          <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
            Duty, Study &amp; Sleep sync from PG2027 — map everything else in 1 tap.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openSheet({ type: 'pg-sync' })}
          className="px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-semibold flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
        >
          <Link2 className="w-3.5 h-3.5" />
          PG27
        </button>
      </section>
    );
  }

  const cat = categories.find((c) => c.id === activeSession.categoryId);
  const elapsedSecs = Math.max(0, Math.floor((nowMs - activeSession.startTs) / 1000));
  const sprintSecsLeft = activeSession.sprintEndTs
    ? Math.max(0, Math.floor((activeSession.sprintEndTs - nowMs) / 1000))
    : null;

  return (
    <section
      className="panel rounded-2xl p-4 space-y-3 border-emerald-500/40"
      style={{ boxShadow: `inset 0 0 0 1px ${cat?.color || '#10b981'}33` }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${cat?.color || '#10b981'}20`, color: cat?.color || '#10b981' }}
          >
            <CategoryIcon name={cat?.icon || 'target'} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 live-dot" />
              Live Moment
            </div>
            <div className="text-sm font-bold text-white truncate">{catDisplayName(cat, stealthMode)}</div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-2xl font-mono font-bold text-white tabular-nums leading-none">
            {formatClockSec(elapsedSecs)}
          </div>
          {sprintSecsLeft !== null && (
            <div className="text-[11px] font-mono text-amber-300 mt-1 tabular-nums">
              {sprintSecsLeft > 0 ? `Sprint: ${formatClockSec(sprintSecsLeft)}` : 'Sprint Done ✓'}
            </div>
          )}
        </div>
      </div>

      {/* Sprint presets */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase text-zinc-500 mr-0.5">Sprint:</span>
          {SPRINT_PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSprintMins(m)}
              className="px-2.5 py-1 rounded-lg bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-[11px] font-mono text-zinc-300 spring-transition active:scale-95 cursor-pointer"
            >
              {m === 0 ? 'Off' : `${m}m`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={discardLive}
            title="Discard timer"
            className="p-2 rounded-xl bg-[#09090b] hover:bg-rose-500/15 border border-[#222228] text-zinc-400 hover:text-rose-300 spring-transition active:scale-95 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={stopAndSaveLive}
            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 spring-transition active:scale-95 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            Stop &amp; Save
          </button>
        </div>
      </div>
    </section>
  );
}
