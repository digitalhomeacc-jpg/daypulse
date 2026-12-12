import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  FLOOR_ITEMS,
  MICRO_AM_SKIN,
  MICRO_PM_SKIN,
  MICRO_ROOM_ZONES,
  type MicroStepDef,
} from '../../data/constants';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { RescueResetTimer } from './RescueResetTimer';

const MICRO_MAP: Record<string, { title: string; steps: MicroStepDef[] }> = {
  room_tidy: { title: '4 Micro-Zones', steps: MICRO_ROOM_ZONES },
  am_skincare: { title: '4 AM Steps', steps: MICRO_AM_SKIN },
  pm_skincare: { title: '2 PM Steps', steps: MICRO_PM_SKIN },
};

export function FloorChecklist() {
  const today = todayISO();
  const floorState = useDayPulseStore((s) => s.dailyCheckins[today]?.floor || {});
  const microState = useDayPulseStore((s) => s.dailyCheckins[today]?.micro || {});
  const toggleFloorItem = useDayPulseStore((s) => s.toggleFloorItem);
  const toggleMicroStep = useDayPulseStore((s) => s.toggleMicroStep);

  const [expandedId, setExpandedId] = useState<string | null>(null);

  const doneCount = FLOOR_ITEMS.filter((it) => floorState[it.id]).length;

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-white">
            The Floor · Priority #1
          </h2>
          <p className="text-[11px] text-zinc-400">
            1-tap baseline — 7/7 counts as a genuine 100% day on Low-Battery mode
          </p>
        </div>
        <span
          className={`px-2 py-1 rounded-lg text-xs font-mono font-bold tabular-nums shrink-0 ${
            doneCount === FLOOR_ITEMS.length
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-[#09090b] text-emerald-400 border border-[#222228]'
          }`}
        >
          {doneCount}/{FLOOR_ITEMS.length}
        </span>
      </div>

      <RescueResetTimer />

      <div className="space-y-1.5">
        {FLOOR_ITEMS.map((item) => {
          const done = Boolean(floorState[item.id]);
          const micro = MICRO_MAP[item.id];
          const isOpen = expandedId === item.id;
          const microDone = micro ? micro.steps.filter((st) => microState[st.id]).length : 0;

          return (
            <div key={item.id} className="space-y-1">
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 spring-transition ${
                  done
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : 'bg-[#09090b] border-[#222228] hover:border-zinc-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleFloorItem(item.id)}
                  className="flex-1 flex items-center gap-2.5 text-left min-w-0 active:scale-[0.99] cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 spring-transition ${
                      done
                        ? 'bg-emerald-500 border-emerald-400 text-zinc-950'
                        : 'border-zinc-600 bg-[#111114]'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-medium leading-snug ${done ? 'text-emerald-100' : 'text-zinc-100'}`}>
                      {item.label}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono text-zinc-500">
                    {micro ? `${microDone}/${micro.steps.length}` : item.tag}
                  </span>
                  {micro && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : item.id)}
                      aria-label={`Expand ${item.label} steps`}
                      className="p-1 rounded-lg bg-[#18181d] hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-400' : ''
                        }`}
                      />
                    </button>
                  )}
                </div>
              </div>

              {micro && isOpen && (
                <div className="ml-4 pl-3 border-l border-[#222228] grid grid-cols-1 sm:grid-cols-2 gap-1.5 py-1 animate-tab-in">
                  {micro.steps.map((st, idx) => {
                    const stDone = Boolean(microState[st.id]);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => toggleMicroStep(st.id)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-[11px] spring-transition active:scale-[0.98] cursor-pointer ${
                          stDone
                            ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                            : 'bg-[#0c0c0f] border-[#222228] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 text-[10px] font-mono ${
                            stDone ? 'bg-emerald-500 text-zinc-950 font-bold' : 'bg-[#18181d] text-zinc-500'
                          }`}
                        >
                          {stDone ? '✓' : idx + 1}
                        </span>
                        <span className="truncate">{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
