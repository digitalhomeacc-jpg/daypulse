import { Check, RefreshCw } from 'lucide-react';
import { DAILY_EDGE_REPS, PERSONALITY_ITEMS } from '../../data/constants';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function PersonalityEdgeCard() {
  const today = todayISO();
  const presence = useDayPulseStore((s) => s.dailyCheckins[today]?.presence || {});
  const edgeIdx = useDayPulseStore((s) => s.dailyCheckins[today]?.edgeIdx ?? 0);
  const edgeDone = useDayPulseStore((s) => Boolean(s.dailyCheckins[today]?.edgeDone));
  const togglePersonalityItem = useDayPulseStore((s) => s.togglePersonalityItem);
  const shuffleEdge = useDayPulseStore((s) => s.shuffleEdge);
  const toggleEdgeDone = useDayPulseStore((s) => s.toggleEdgeDone);

  const doneCount = PERSONALITY_ITEMS.filter((it) => presence[it.id]).length;
  const challenge = DAILY_EDGE_REPS[edgeIdx % DAILY_EDGE_REPS.length];

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">
            Personality &amp; Real-World Edge
          </h3>
          <p className="text-[11px] text-zinc-400">Social courage, composure, guitar, depth &amp; offline presence</p>
        </div>
        <span className="text-xs font-mono font-bold text-amber-400">
          {doneCount}/{PERSONALITY_ITEMS.length}
        </span>
      </div>

      <div className="space-y-1.5">
        {PERSONALITY_ITEMS.map((item) => {
          const done = Boolean(presence[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => togglePersonalityItem(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-left spring-transition active:scale-[0.985] cursor-pointer ${
                done
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-100'
                  : 'bg-[#09090b] border-[#222228] text-zinc-200 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                    done ? 'bg-emerald-500 border-emerald-400 text-zinc-950' : 'border-zinc-600 bg-[#111114]'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                </span>
                <span className="text-xs font-medium leading-snug">{item.label}</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">{item.tag}</span>
            </button>
          );
        })}
      </div>

      {/* Swappable Daily Real-World Challenge */}
      <div className="p-3 rounded-xl bg-[#09090b] border border-[#222228] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
            Today’s Real-World Challenge
          </span>
          <button
            type="button"
            onClick={shuffleEdge}
            className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Swap
          </button>
        </div>
        <p className="text-xs text-zinc-200 leading-relaxed">{challenge}</p>
        <button
          type="button"
          onClick={toggleEdgeDone}
          className={`w-full py-2 rounded-xl text-xs font-semibold spring-transition active:scale-[0.98] cursor-pointer ${
            edgeDone
              ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
              : 'bg-zinc-100 hover:bg-white text-zinc-950'
          }`}
        >
          {edgeDone ? 'Real-World Challenge Done ✓' : 'Complete Challenge (+30 XP)'}
        </button>
      </div>
    </section>
  );
}
