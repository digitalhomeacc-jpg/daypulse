import type { ChartData, ChartOptions } from 'chart.js';
import { useMemo, useState } from 'react';
import { Scale } from 'lucide-react';
import { formatShortDate, offsetDateISO, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { ChartCanvas } from '../ui/ChartCanvas';

export function WeightTrendCard() {
  const today = todayISO();
  const weightByDate = useDayPulseStore((s) => s.weightByDate);
  const targetWeightKg = useDayPulseStore((s) => s.targetWeightKg);
  const saveWeight = useDayPulseStore((s) => s.saveWeight);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const [input, setInput] = useState(() =>
    weightByDate[today] !== undefined ? String(weightByDate[today]) : ''
  );

  const { labels, values, latest } = useMemo(() => {
    const lbls: string[] = [];
    const vals: Array<number | null> = [];
    let lastVal: number | null = null;
    for (let i = -13; i <= 0; i++) {
      const d = offsetDateISO(today, i);
      lbls.push(formatShortDate(d));
      const v = weightByDate[d];
      if (typeof v === 'number') {
        vals.push(v);
        lastVal = v;
      } else {
        vals.push(null);
      }
    }
    return { labels: lbls, values: vals, latest: lastVal };
  }, [weightByDate, today]);

  const chartData = useMemo<ChartData<'line'>>(
    () => ({
      labels,
      datasets: [
        {
          label: 'Body Weight (kg)',
          data: values,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          tension: 0.3,
          spanGaps: true,
          fill: true,
          pointRadius: 3,
        },
      ],
    }),
    [labels, values]
  );

  const chartOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#71717a', font: { size: 10 }, maxTicksLimit: 6 },
        },
        y: {
          grid: { color: 'rgba(161, 161, 170, 0.08)' },
          ticks: { color: '#71717a', font: { size: 10 } },
        },
      },
      plugins: { legend: { display: false } },
    }),
    []
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(input);
    if (!num || num < 35 || num > 180) {
      pushToast('Enter a valid weight in kg (35–180)', 'warn');
      return;
    }
    saveWeight(num);
  };

  const hasPoints = values.some((v) => v !== null);
  const targetNum = Number(targetWeightKg);
  const delta = latest !== null && targetNum > 0 ? Number((latest - targetNum).toFixed(1)) : null;

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-emerald-400" />
            14-Day Body Weight
          </h3>
          <p className="text-[11px] text-zinc-400">
            {latest !== null ? `Latest: ${latest} kg` : 'Log morning weight'}
            {delta !== null && ` · ${delta > 0 ? `+${delta}` : delta} kg vs target`}
          </p>
        </div>

        <form onSubmit={handleSave} className="flex items-center gap-1.5">
          <input
            type="number"
            step="0.1"
            placeholder="74.5"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="w-20 px-2.5 py-1.5 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
          >
            Save
          </button>
        </form>
      </div>

      {hasPoints ? (
        <div className="h-36">
          <ChartCanvas type="line" data={chartData} options={chartOptions} />
        </div>
      ) : (
        <p className="text-[11px] text-zinc-500">Log your weight for a few days to visualize your 14-day trend.</p>
      )}
    </section>
  );
}
