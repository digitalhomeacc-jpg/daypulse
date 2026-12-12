import { useEffect, useState } from 'react';
import { TRIGGERS } from '../../data/constants';
import { catDisplayName } from '../../lib/analytics';
import { hhmmToMins, minsToHHMM, nowMins, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function LogMomentSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const categories = useDayPulseStore((s) => s.categories);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const upsertLog = useDayPulseStore((s) => s.upsertLog);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const open = sheet.type === 'log';
  const editLog = open ? sheet.editLog : undefined;

  const [categoryId, setCategoryId] = useState('duty');
  const [date, setDate] = useState(todayISO());
  const [startHHMM, setStartHHMM] = useState('09:00');
  const [endHHMM, setEndHHMM] = useState('10:00');
  const [trigger, setTrigger] = useState('Focused');
  const [count, setCount] = useState('1');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editLog) {
      setCategoryId(editLog.categoryId);
      setDate(editLog.date);
      setStartHHMM(minsToHHMM(editLog.startMin));
      setEndHHMM(minsToHHMM(editLog.endMin));
      setTrigger(editLog.trigger || 'Focused');
      setCount(editLog.count ? String(editLog.count) : '1');
      setNote(editLog.note || '');
      return;
    }
    const defEnd = sheet.endMin ?? Math.max(30, nowMins());
    const defStart = sheet.startMin ?? Math.max(0, defEnd - 30);
    setCategoryId(sheet.categoryId || categories[0]?.id || 'duty');
    setDate(sheet.date || todayISO());
    setStartHHMM(minsToHHMM(defStart));
    setEndHHMM(minsToHHMM(defEnd));
    setTrigger('Focused');
    setCount('1');
    setNote('');
  }, [open, editLog, sheet, categories]);

  const selectedCat = categories.find((c) => c.id === categoryId);
  const showCount = selectedCat && (selectedCat.mode === 'count' || selectedCat.mode === 'both');
  const privateHidden = Boolean(stealthMode && selectedCat?.isPrivate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sMin = hhmmToMins(startHHMM);
    let eMin = hhmmToMins(endHHMM);
    if (eMin <= sMin) eMin = Math.min(1440, sMin + (selectedCat?.defaultMins || 15));
    if (eMin <= sMin) {
      pushToast('End time must be after start time', 'warn');
      return;
    }

    upsertLog({
      id: editLog?.id,
      categoryId,
      date,
      startMin: sMin,
      endMin: eMin,
      count: showCount ? Math.max(1, Number(count) || 1) : null,
      trigger,
      note: privateHidden ? editLog?.note || '' : note.trim(),
      source: editLog?.source,
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title={editLog ? 'Edit Moment' : 'Log a Moment'}
      subtitle="Add or fill any block in your 24-hour timeline."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-zinc-300">Activity</span>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {catDisplayName(c, stealthMode)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-zinc-300">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-zinc-300">Start</span>
            <input
              type="time"
              value={startHHMM}
              onChange={(e) => setStartHHMM(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-zinc-300">End</span>
            <input
              type="time"
              value={endHHMM}
              onChange={(e) => setEndHHMM(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-zinc-300">Context / Trigger</span>
            <select
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white"
            >
              <option value="">None</option>
              {TRIGGERS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          {showCount && (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-zinc-300">Count</span>
              <input
                type="number"
                min="1"
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
          )}
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-zinc-300">Note</span>
          <input
            type="text"
            disabled={privateHidden}
            placeholder={
              privateHidden
                ? 'Private notes locked while Stealth Mode is ON'
                : 'Optional note...'
            }
            value={privateHidden ? '' : note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white disabled:opacity-50"
          />
        </label>

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
        >
          {editLog ? 'Update Moment' : 'Save Moment'}
        </button>
      </form>
    </BottomSheet>
  );
}
