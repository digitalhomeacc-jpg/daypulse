import { useEffect, useState } from 'react';
import { LifeBuoy, ShieldCheck } from 'lucide-react';
import { TRIGGERS } from '../../data/constants';
import { catDisplayName } from '../../lib/analytics';
import { formatClockSec } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

const TOTAL_URGE_SECS = 90;

export function UrgeShieldCard() {
  const categories = useDayPulseStore((s) => s.categories);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const logUrgeResisted = useDayPulseStore((s) => s.logUrgeResisted);
  const openSheet = useDayPulseStore((s) => s.openSheet);

  const reduceCats = categories.filter((c) => c.group === 'reduce');
  const [selectedCat, setSelectedCat] = useState(() => reduceCats[0]?.id || 'cigs');
  const [trigger, setTrigger] = useState<string>('Late Night');
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [secsLeft, setSecsLeft] = useState(TOTAL_URGE_SECS);

  useEffect(() => {
    if (!running || !startedAt) {
      setSecsLeft(TOTAL_URGE_SECS);
      return;
    }
    const tick = () => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const rem = Math.max(0, TOTAL_URGE_SECS - elapsed);
      setSecsLeft(rem);
      if (rem <= 0) {
        setRunning(false);
        setStartedAt(null);
        logUrgeResisted(selectedCat, trigger);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [running, startedAt, selectedCat, trigger, logUrgeResisted]);

  const elapsed = TOTAL_URGE_SECS - secsLeft;
  const cycle = elapsed % 14;
  let phaseText = 'Ready';
  let ringScale = 0.84;
  if (running) {
    if (cycle < 4) {
      phaseText = 'Inhale slowly...';
      ringScale = 1.04;
    } else if (cycle < 8) {
      phaseText = 'Hold steady...';
      ringScale = 1.04;
    } else {
      phaseText = 'Exhale & drop...';
      ringScale = 0.72;
    }
  }

  return (
    <section className="panel rounded-2xl p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            90-Second Urge Shield
          </h2>
          <p className="text-[11px] text-zinc-400">Ride the neurochemical wave without reacting</p>
        </div>
        <button
          type="button"
          onClick={() => openSheet({ type: 'sos' })}
          className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-semibold flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
        >
          <LifeBuoy className="w-3.5 h-3.5" />
          Hard Moment SOS
        </button>
      </div>

      {/* Guided Breathing Ring */}
      <div className="flex items-center gap-4 p-3.5 rounded-xl bg-[#09090b] border border-[#222228]">
        <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
          <div
            className="w-16 h-16 rounded-full border-2 border-emerald-400/70 bg-emerald-500/10 breath-circle flex items-center justify-center"
            style={{ transform: `scale(${ringScale})` }}
          >
            <span className="text-sm font-mono font-bold text-white tabular-nums">
              {formatClockSec(secsLeft)}
            </span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="text-xs font-semibold text-emerald-300">{phaseText}</div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              aria-label="Target watchlist habit"
              className="px-2 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-[11px] text-zinc-200 truncate"
            >
              {reduceCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {catDisplayName(c, stealthMode)}
                </option>
              ))}
            </select>
            <select
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              aria-label="Urge trigger"
              className="px-2 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-[11px] text-zinc-200 truncate"
            >
              {TRIGGERS.filter((t) => t !== 'Focused').map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (running) {
              setRunning(false);
              setStartedAt(null);
            } else {
              setStartedAt(Date.now());
              setRunning(true);
            }
          }}
          className={`flex-1 py-2.5 rounded-xl text-xs font-semibold spring-transition active:scale-[0.98] cursor-pointer ${
            running
              ? 'bg-rose-500/15 border border-rose-500/35 text-rose-200'
              : 'bg-zinc-100 hover:bg-white text-zinc-950'
          }`}
        >
          {running ? 'Cancel 90s Pause' : 'Start 90s Pause'}
        </button>
        <button
          type="button"
          onClick={() => logUrgeResisted(selectedCat, trigger)}
          className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold spring-transition active:scale-[0.98] cursor-pointer"
        >
          Beat Wave (+20 XP)
        </button>
      </div>
    </section>
  );
}
