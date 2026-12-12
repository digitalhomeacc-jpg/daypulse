import { Smartphone, Upload, Watch } from 'lucide-react';
import { useMemo } from 'react';
import { computeReadiness } from '../../lib/analytics';
import { todayISO } from '../../lib/dates';
import { parseHealthPayload } from '../../lib/healthImport';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { ProgressRing } from '../ui/ProgressRing';

export function ReadinessHeroCard() {
  const state = useDayPulseStore();
  const today = todayISO();
  const readiness = useMemo(() => computeReadiness(state, today), [state, today]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseHealthPayload(String(reader.result || ''), file.name);
      if (!parsed) {
        state.pushToast('No recognized Apple Health / Google Health fields found', 'danger');
        return;
      }
      state.saveWatchMetrics(
        parsed.date,
        { ...parsed.updates, source: parsed.sourceLabel },
        `Imported ${parsed.count} metrics (${file.name})`
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section className="panel rounded-2xl p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400 truncate">
          <Watch className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Apple Watch · Recovery</span>
        </div>
        <span
          className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-[#09090b] border border-[#222228] whitespace-nowrap shrink-0"
          style={{ color: readiness.color }}
        >
          {readiness.zone}
        </span>
      </div>

      <div className="flex items-center gap-4">
        <ProgressRing
          percent={readiness.score ?? 0}
          size={82}
          strokeWidth={7}
          strokeColor={readiness.score !== null ? readiness.color : '#27272a'}
        >
          <span className="text-lg font-bold text-white tabular-nums leading-none">
            {readiness.score ?? '—'}
          </span>
          <span className="text-[9px] font-mono uppercase text-zinc-400 mt-1">Ready</span>
        </ProgressRing>

        <div className="flex-1 min-w-0 space-y-2">
          <p className="text-xs text-zinc-300 leading-relaxed">{readiness.advice}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => state.openSheet({ type: 'health-sync' })}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center gap-1.5 spring-transition active:scale-95 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              iPhone Shortcut Guide
            </button>
            <label className="px-3 py-1.5 rounded-xl bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 spring-transition active:scale-95 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Import XML/JSON/CSV
              <input type="file" accept=".xml,.json,.csv" onChange={handleFile} className="hidden" />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
