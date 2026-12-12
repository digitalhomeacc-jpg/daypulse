import { Droplets } from 'lucide-react';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function HydrationCard() {
  const today = todayISO();
  const glasses = useDayPulseStore((s) => s.waterByDate[today] || 0);
  const adjustWater = useDayPulseStore((s) => s.adjustWater);

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Droplets className="w-3.5 h-3.5 text-sky-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">Hydration</h3>
        </div>
        <span className="text-xs font-mono font-bold text-sky-400">
          {(glasses * 0.25).toFixed(2)}L <span className="text-zinc-500">({glasses} × 250ml)</span>
        </span>
      </div>

      <div className="grid grid-cols-10 gap-1.5">
        {Array.from({ length: 10 }, (_, idx) => {
          const filled = idx < glasses;
          return (
            <div
              key={idx}
              className={`h-5 rounded-md border spring-transition ${
                filled
                  ? 'bg-sky-400/80 border-sky-300'
                  : 'bg-[#09090b] border-[#222228]'
              }`}
            />
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => adjustWater(-1)}
          className="px-3.5 py-2 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-300 spring-transition active:scale-95 cursor-pointer"
        >
          -1
        </button>
        <button
          type="button"
          onClick={() => adjustWater(1)}
          className="flex-1 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-semibold spring-transition active:scale-[0.98] cursor-pointer"
        >
          + 250ml Glass
        </button>
      </div>
    </section>
  );
}
