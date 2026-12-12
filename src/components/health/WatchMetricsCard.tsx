import { useEffect, useState } from 'react';
import { ChevronDown, Save } from 'lucide-react';
import { getWatch } from '../../lib/analytics';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function WatchMetricsCard() {
  const today = todayISO();
  const watchByDate = useDayPulseStore((s) => s.watchByDate);
  const saveWatchMetrics = useDayPulseStore((s) => s.saveWatchMetrics);
  const w = getWatch({ watchByDate }, today);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    move: String(w.move || ''),
    exercise: String(w.exercise || ''),
    stand: String(w.stand || ''),
    steps: String(w.steps || ''),
    sleep: String(w.sleep || ''),
    rhr: String(w.rhr || ''),
    hrv: String(w.hrv || ''),
    vo2: String(w.vo2 || ''),
    spo2: String(w.spo2 || ''),
    workoutDone: Boolean(w.workoutDone),
  });

  useEffect(() => {
    setForm({
      move: String(w.move || ''),
      exercise: String(w.exercise || ''),
      stand: String(w.stand || ''),
      steps: String(w.steps || ''),
      sleep: String(w.sleep || ''),
      rhr: String(w.rhr || ''),
      hrv: String(w.hrv || ''),
      vo2: String(w.vo2 || ''),
      spo2: String(w.spo2 || ''),
      workoutDone: Boolean(w.workoutDone),
    });
  }, [w.move, w.exercise, w.stand, w.steps, w.sleep, w.rhr, w.hrv, w.vo2, w.spo2, w.workoutDone]);

  const metrics = [
    { label: 'Move', val: w.move ? `${w.move} kcal` : '—', tone: 'text-rose-400' },
    { label: 'Exercise', val: w.exercise ? `${w.exercise}m` : '—', tone: 'text-emerald-400' },
    { label: 'Stand', val: w.stand ? `${w.stand}h` : '—', tone: 'text-sky-400' },
    { label: 'Steps', val: w.steps ? Number(w.steps).toLocaleString() : '—', tone: 'text-white' },
    { label: 'Sleep', val: w.sleep ? `${w.sleep}h` : '—', tone: 'text-sky-300' },
    { label: 'Resting HR', val: w.rhr ? `${w.rhr} bpm` : '—', tone: 'text-rose-300' },
    { label: 'HRV', val: w.hrv ? `${w.hrv} ms` : '—', tone: 'text-emerald-300' },
    { label: 'VO2 Max', val: w.vo2 ? `${w.vo2}` : '—', tone: 'text-amber-300' },
    { label: 'SpO2', val: w.spo2 ? `${w.spo2}%` : '—', tone: 'text-sky-200' },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveWatchMetrics(
      today,
      {
        move: form.move ? Number(form.move) : '',
        exercise: form.exercise ? Number(form.exercise) : '',
        stand: form.stand ? Number(form.stand) : '',
        steps: form.steps ? Number(form.steps) : '',
        sleep: form.sleep ? Number(form.sleep) : '',
        rhr: form.rhr ? Number(form.rhr) : '',
        hrv: form.hrv ? Number(form.hrv) : '',
        vo2: form.vo2 ? Number(form.vo2) : '',
        spo2: form.spo2 ? Number(form.spo2) : '',
        workoutDone: form.workoutDone,
        source: 'Manual Watch Entry',
      },
      'Watch metrics saved'
    );
    setEditing(false);
  };

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">Apple Watch Vitals</h3>
          <p className="text-[11px] text-zinc-500">
            {w.source ? `Source: ${w.source}` : 'Awaiting Shortcut sync or manual input'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="px-2.5 py-1.5 rounded-xl bg-[#09090b] border border-[#222228] text-[11px] font-semibold text-zinc-300 flex items-center gap-1 cursor-pointer"
        >
          <span>Edit</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${editing ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {metrics.map((m) => (
          <div key={m.label} className="p-2.5 rounded-xl bg-[#09090b] border border-[#222228]">
            <div className="text-[10px] text-zinc-500">{m.label}</div>
            <div className={`text-xs font-mono font-bold mt-0.5 tabular-nums ${m.tone}`}>{m.val}</div>
          </div>
        ))}
      </div>

      {editing && (
        <form onSubmit={handleSubmit} className="pt-2 border-t border-[#222228] space-y-3 animate-tab-in">
          <div className="grid grid-cols-3 gap-2">
            {[
              { key: 'move', label: 'Move kcal', placeholder: '650' },
              { key: 'exercise', label: 'Exercise m', placeholder: '45' },
              { key: 'stand', label: 'Stand hrs', placeholder: '12' },
              { key: 'steps', label: 'Steps', placeholder: '9500' },
              { key: 'sleep', label: 'Sleep hrs', placeholder: '7.2', step: '0.1' },
              { key: 'rhr', label: 'RHR bpm', placeholder: '58' },
              { key: 'hrv', label: 'HRV ms', placeholder: '62' },
              { key: 'vo2', label: 'VO2 Max', placeholder: '46.5', step: '0.1' },
              { key: 'spo2', label: 'SpO2 %', placeholder: '99' },
            ].map((f) => (
              <label key={f.key} className="block space-y-1">
                <span className="text-[10px] text-zinc-400">{f.label}</span>
                <input
                  type="number"
                  step={f.step || '1'}
                  placeholder={f.placeholder}
                  value={form[f.key as keyof typeof form] as string}
                  onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
                />
              </label>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.workoutDone}
              onChange={(e) => setForm((prev) => ({ ...prev, workoutDone: e.target.checked }))}
              className="accent-emerald-500 w-4 h-4"
            />
            <span>Strength / Workout completed today</span>
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Watch Metrics
          </button>
        </form>
      )}
    </section>
  );
}
