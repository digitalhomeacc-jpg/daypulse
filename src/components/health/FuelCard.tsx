import { useMemo, useState } from 'react';
import { Plus, Trash2, Utensils, X } from 'lucide-react';
import { FOOD_PRESETS } from '../../data/constants';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function FuelCard() {
  const today = todayISO();
  const foodLogs = useDayPulseStore((s) => s.foodLogs);
  const customFoodPresets = useDayPulseStore((s) => s.customFoodPresets);
  const proteinGoal = useDayPulseStore((s) => s.proteinGoal);
  const calorieGoal = useDayPulseStore((s) => s.calorieGoal);
  const logFoodPreset = useDayPulseStore((s) => s.logFoodPreset);
  const addCustomFood = useDayPulseStore((s) => s.addCustomFood);
  const deleteFood = useDayPulseStore((s) => s.deleteFood);
  const deleteCustomPreset = useDayPulseStore((s) => s.deleteCustomPreset);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [name, setName] = useState('');
  const [slot, setSlot] = useState('Meal');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [saveAsPreset, setSaveAsPreset] = useState(false);

  const todayFoods = useMemo(
    () => foodLogs.filter((f) => f.date === today).sort((a, b) => b.createdAt - a.createdAt),
    [foodLogs, today]
  );

  const totals = useMemo(() => {
    return todayFoods.reduce(
      (acc, f) => ({
        kcal: acc.kcal + (Number(f.kcal) || 0),
        p: acc.p + (Number(f.p) || 0),
        c: acc.c + (Number(f.c) || 0),
        f: acc.f + (Number(f.f) || 0),
      }),
      { kcal: 0, p: 0, c: 0, f: 0 }
    );
  }, [todayFoods]);

  const pPct = proteinGoal > 0 ? Math.min(100, Math.round((totals.p / proteinGoal) * 100)) : 0;
  const kPct = calorieGoal > 0 ? Math.min(100, Math.round((totals.kcal / calorieGoal) * 100)) : 0;

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      pushToast('Enter a meal name first', 'warn');
      return;
    }
    addCustomFood({
      name: clean,
      slot,
      kcal: Math.max(0, Number(kcal) || 0),
      p: Math.max(0, Number(protein) || 0),
      c: Math.max(0, Number(carbs) || 0),
      f: Math.max(0, Number(fat) || 0),
      saveAsPreset,
    });
    setName('');
    setKcal('');
    setProtein('');
    setCarbs('');
    setFat('');
    setSaveAsPreset(false);
    setShowCustomForm(false);
  };

  return (
    <section className="panel rounded-2xl p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
            <Utensils className="w-3.5 h-3.5 text-emerald-400" />
            Body Fuel &amp; High-Protein Staples
          </h3>
          <p className="text-[11px] text-zinc-400">Auto-checks "Real Meal" on The Floor</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCustomForm((v) => !v)}
          className="px-2.5 py-1.5 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-[11px] font-semibold text-zinc-200 flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Custom
        </button>
      </div>

      {/* Macro Bars */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-2.5 rounded-xl bg-[#09090b] border border-[#222228] space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Protein</span>
            <span className="font-mono font-bold text-emerald-400">
              {totals.p}g <span className="text-zinc-500">/ {proteinGoal}g</span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[#18181d] overflow-hidden">
            <div className="h-full rounded-full bg-emerald-400 transition-all duration-300" style={{ width: `${pPct}%` }} />
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#09090b] border border-[#222228] space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Calories</span>
            <span className="font-mono font-bold text-sky-400">
              {totals.kcal} <span className="text-zinc-500">/ {calorieGoal}</span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[#18181d] overflow-hidden">
            <div className="h-full rounded-full bg-sky-400 transition-all duration-300" style={{ width: `${kPct}%` }} />
          </div>
        </div>
      </div>

      {/* Custom Meal Form */}
      {showCustomForm && (
        <form onSubmit={handleAddCustom} className="p-3 rounded-xl bg-[#09090b] border border-zinc-700 space-y-2.5 animate-tab-in">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Meal name (e.g. Chicken Rice Bowl)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs text-white"
            />
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs text-white"
            >
              <option>Breakfast</option>
              <option>Lunch</option>
              <option>Post-Workout</option>
              <option>Snack</option>
              <option>Dinner</option>
            </select>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <input type="number" placeholder="kcal" value={kcal} onChange={(e) => setKcal(e.target.value)} className="px-2 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white" />
            <input type="number" placeholder="P (g)" value={protein} onChange={(e) => setProtein(e.target.value)} className="px-2 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white" />
            <input type="number" placeholder="C (g)" value={carbs} onChange={(e) => setCarbs(e.target.value)} className="px-2 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white" />
            <input type="number" placeholder="F (g)" value={fat} onChange={(e) => setFat(e.target.value)} className="px-2 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white" />
          </div>
          <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={saveAsPreset}
              onChange={(e) => setSaveAsPreset(e.target.checked)}
              className="accent-emerald-500 w-4 h-4"
            />
            <span>Save as 1-tap custom staple</span>
          </label>
          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold cursor-pointer"
          >
            Log Meal
          </button>
        </form>
      )}

      {/* 1-Tap Staples */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {FOOD_PRESETS.map((pr) => (
          <button
            key={pr.id}
            type="button"
            onClick={() => logFoodPreset(pr.id)}
            className="p-2.5 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] flex items-center justify-between gap-2 text-left spring-transition active:scale-[0.98] cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{pr.name}</div>
              <div className="text-[10px] text-zinc-500 truncate">{pr.desc}</div>
            </div>
            <div className="text-right font-mono shrink-0">
              <div className="text-[11px] font-bold text-emerald-400">{pr.p}g P</div>
              <div className="text-[10px] text-zinc-500">{pr.kcal} kcal</div>
            </div>
          </button>
        ))}

        {customFoodPresets.map((pr) => (
          <div
            key={pr.id}
            className="p-2.5 rounded-xl bg-[#09090b] border border-sky-500/25 flex items-center justify-between gap-2"
          >
            <button
              type="button"
              onClick={() => logFoodPreset(pr.id)}
              className="flex-1 min-w-0 text-left cursor-pointer"
            >
              <div className="text-xs font-semibold text-white truncate">{pr.name}</div>
              <div className="text-[10px] font-mono text-sky-400">
                {pr.p}g P · {pr.kcal} kcal
              </div>
            </button>
            <button
              type="button"
              onClick={() => deleteCustomPreset(pr.id)}
              aria-label={`Remove custom staple ${pr.name}`}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Today's Food Log */}
      {todayFoods.length > 0 && (
        <div className="pt-2 border-t border-[#222228] space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Logged Today ({todayFoods.length})
          </div>
          {todayFoods.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#09090b] border border-[#222228]"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-200 truncate">{f.name}</div>
                <div className="text-[10px] font-mono text-zinc-500">
                  {f.slot} · {f.p}g P · {f.kcal} kcal
                </div>
              </div>
              <button
                type="button"
                onClick={() => deleteFood(f.id)}
                aria-label="Delete food log"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
