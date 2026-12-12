import { useEffect, useState } from 'react';
import { Shuffle, Volume2 } from 'lucide-react';
import { SOS_MICRO_ACTIONS } from '../../data/constants';
import { playSoftChime } from '../../lib/audio';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function HardMomentSosSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const categories = useDayPulseStore((s) => s.categories);
  const ambientMode = useDayPulseStore((s) => s.ambientMode);
  const setAmbient = useDayPulseStore((s) => s.setAmbient);
  const logUrgeResisted = useDayPulseStore((s) => s.logUrgeResisted);

  const open = sheet.type === 'sos';
  const [sighRunning, setSighRunning] = useState(false);
  const [sec, setSec] = useState(0);
  const [actionIdx, setActionIdx] = useState(0);

  useEffect(() => {
    if (!open) {
      setSighRunning(false);
      setSec(0);
      return;
    }
    setActionIdx(Math.floor(Math.random() * SOS_MICRO_ACTIONS.length));
  }, [open]);

  useEffect(() => {
    if (!sighRunning) return;
    const id = setInterval(() => {
      setSec((prev) => {
        const next = prev + 1;
        if (next >= 50) {
          setSighRunning(false);
          playSoftChime();
          return 50;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [sighRunning]);

  const cycleNum = Math.min(5, Math.floor(sec / 10) + 1);
  const inCycle = sec % 10;
  let phase = 'Ready';
  let ringScale = 0.84;
  if (sec >= 50) {
    phase = 'Calmer ✓';
    ringScale = 0.9;
  } else if (sighRunning) {
    if (inCycle < 3) {
      phase = 'Inhale 1';
      ringScale = 0.98;
    } else if (inCycle === 3) {
      phase = 'Top-Up +';
      ringScale = 1.12;
    } else {
      phase = 'Long Exhale';
      ringScale = 0.68;
    }
  }

  const defaultReduceId = categories.find((c) => c.group === 'reduce')?.id || 'cigs';

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title="Hard Moment SOS"
      subtitle="Physiological Sigh + Reality Check + 2-Minute Action"
    >
      <div className="space-y-4">
        {/* Physiological Sigh */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] flex items-center gap-4">
          <div className="w-20 h-20 flex items-center justify-center shrink-0">
            <div
              className="w-16 h-16 rounded-full border-2 border-sky-400/70 bg-sky-500/10 breath-circle flex flex-col items-center justify-center"
              style={{ transform: `scale(${ringScale})` }}
            >
              <span className="text-[11px] font-bold text-white leading-none">{phase}</span>
              <span className="text-[10px] font-mono text-sky-300 mt-1">
                {sighRunning || sec >= 50 ? `${cycleNum} / 5` : '0 / 5'}
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="text-xs font-semibold text-white">Double-Inhale Physiological Sigh</div>
            <p className="text-[11px] text-zinc-400 leading-snug">
              Two quick inhales through the nose, then one long slow exhale. Drops heart rate fast.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (sighRunning) {
                    setSighRunning(false);
                  } else {
                    setSec(0);
                    setSighRunning(true);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                {sighRunning ? 'Stop Sighs' : 'Start 5 Sighs'}
              </button>
              <button
                type="button"
                onClick={() => setAmbient(ambientMode === 'brown' ? 'off' : 'brown')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  ambientMode === 'brown'
                    ? 'bg-emerald-500 border-emerald-400 text-zinc-950'
                    : 'bg-[#111114] border-[#222228] text-zinc-200'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {ambientMode === 'brown' ? 'Brown Noise On' : 'Brown Noise'}
              </button>
            </div>
          </div>
        </div>

        {/* Play the Tape Forward */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-1.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
            Play the Tape Forward
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">
            Giving in buys 10 minutes of fog followed by morning heaviness. Riding this 90-second wave
            keeps your Floor, sleep, and self-respect completely intact.
          </p>
        </div>

        {/* 1-Tap Replacement Roulette */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
              Do This Now (Takes &lt; 2 Mins)
            </span>
            <button
              type="button"
              onClick={() => setActionIdx((i) => (i + 1) % SOS_MICRO_ACTIONS.length)}
              className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <Shuffle className="w-3 h-3" />
              Another Move
            </button>
          </div>
          <p className="text-sm font-semibold text-white leading-snug">
            {SOS_MICRO_ACTIONS[actionIdx]}
          </p>
          <button
            type="button"
            onClick={() => {
              setSighRunning(false);
              logUrgeResisted(defaultReduceId, 'SOS Reset');
              closeSheet();
            }}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold spring-transition active:scale-[0.98] cursor-pointer"
          >
            I Did It · Wave Beat (+20 XP)
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
