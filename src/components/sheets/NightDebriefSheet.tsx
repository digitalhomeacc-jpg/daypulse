import { useEffect, useState } from 'react';
import { MoonStar } from 'lucide-react';
import { FLOOR_ITEMS, TOMORROW_LOCK_PRESETS } from '../../data/constants';
import { computeDayStats } from '../../lib/analytics';
import { formatDuration, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function NightDebriefSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const logs = useDayPulseStore((s) => s.logs);
  const categories = useDayPulseStore((s) => s.categories);
  const foodLogs = useDayPulseStore((s) => s.foodLogs);
  const urges = useDayPulseStore((s) => s.urges);
  const dailyCheckins = useDayPulseStore((s) => s.dailyCheckins);
  const debriefsByDate = useDayPulseStore((s) => s.debriefsByDate);
  const saveDebrief = useDayPulseStore((s) => s.saveDebrief);

  const today = todayISO();
  const existing = debriefsByDate[today];

  const [win, setWin] = useState('');
  const [lesson, setLesson] = useState('');
  const [tomorrowLock, setTomorrowLock] = useState('');

  const open = sheet.type === 'debrief';

  useEffect(() => {
    if (!open) return;
    setWin(existing?.win || '');
    setLesson(existing?.lesson && !stealthMode ? existing.lesson : '');
    setTomorrowLock(existing?.tomorrowLock || '');
  }, [open, existing, stealthMode]);

  const doneFloor = FLOOR_ITEMS.filter((it) => dailyCheckins[today]?.floor?.[it.id]).length;
  const protein = foodLogs
    .filter((f) => f.date === today)
    .reduce((sum, f) => sum + (Number(f.p) || 0), 0);
  const urgesToday = urges.filter((u) => u.date === today).length;
  const stats = computeDayStats(logs, categories, today);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveDebrief({
      win: win.trim(),
      lesson: lesson.trim() || (stealthMode && existing?.lesson ? existing.lesson : ''),
      tomorrowLock: tomorrowLock.trim(),
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title="60-Second Night Debrief"
      subtitle="Review the day cleanly and lock tomorrow’s first 10 minutes."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-[#09090b] border border-[#222228]">
            <div className="text-[10px] text-zinc-500">Floor</div>
            <div className="text-sm font-bold text-emerald-400 tabular-nums">
              {doneFloor}/{FLOOR_ITEMS.length}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#09090b] border border-[#222228]">
            <div className="text-[10px] text-zinc-500">Protein</div>
            <div className="text-sm font-bold text-white tabular-nums">{protein}g</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#09090b] border border-[#222228]">
            <div className="text-[10px] text-zinc-500">Mapped</div>
            <div className="text-sm font-bold text-sky-400 tabular-nums">
              {formatDuration(stats.totalMins)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#09090b] border border-[#222228]">
            <div className="text-[10px] text-zinc-500">Urges Beat</div>
            <div className="text-sm font-bold text-amber-400 tabular-nums">{urgesToday}</div>
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-zinc-200">1 Win Today</span>
          <input
            type="text"
            placeholder="e.g. Showered, cleared desk, hit protein goal"
            value={win}
            onChange={(e) => setWin(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-zinc-200">
            1 Drag to Drop {stealthMode && <span className="text-zinc-500">(Stealth masked)</span>}
          </span>
          <input
            type="text"
            placeholder={
              stealthMode && existing?.lesson
                ? '•••••• Saved (Stealth protected — leave blank to keep)'
                : 'e.g. Put phone on desk charger before 12:30 AM'
            }
            value={lesson}
            onChange={(e) => setLesson(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white"
          />
        </label>

        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-emerald-300">
              Lock Tomorrow’s First 10 Minutes
            </span>
            <input
              type="text"
              placeholder="Pins to the top of Today tomorrow morning..."
              value={tomorrowLock}
              onChange={(e) => setTomorrowLock(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-emerald-500/35 text-[16px] sm:text-xs text-white"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {TOMORROW_LOCK_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTomorrowLock(preset)}
                className="px-2.5 py-1.5 rounded-lg bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-[11px] text-zinc-300 text-left cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 spring-transition active:scale-[0.98] cursor-pointer"
        >
          <MoonStar className="w-4 h-4" />
          Lock Night Debrief (+25 XP)
        </button>
      </form>
    </BottomSheet>
  );
}
