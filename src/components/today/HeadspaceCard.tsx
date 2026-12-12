import { useEffect, useState } from 'react';
import { LifeBuoy, Send } from 'lucide-react';
import { MOOD_COACH, MOOD_OPTIONS } from '../../data/constants';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function HeadspaceCard() {
  const today = todayISO();
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const mood = useDayPulseStore((s) => s.dailyCheckins[today]?.mood ?? null);
  const note = useDayPulseStore((s) => s.dailyCheckins[today]?.note || '');
  const setMood = useDayPulseStore((s) => s.setMood);
  const saveStabilityNote = useDayPulseStore((s) => s.saveStabilityNote);
  const openSheet = useDayPulseStore((s) => s.openSheet);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (!note) setDraft('');
    else if (stealthMode) setDraft('');
    else setDraft(note);
  }, [note, stealthMode]);

  const coach = mood ? MOOD_COACH[mood] : null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      pushToast('Write 1 honest line first', 'warn');
      return;
    }
    saveStabilityNote(trimmed);
    if (stealthMode) setDraft('');
  };

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-white">Headspace</h2>
          <p className="text-[11px] text-zinc-400">Honest check-in · mood 1–2 switches to Low-Battery</p>
        </div>
        <button
          type="button"
          onClick={() => openSheet({ type: 'sos' })}
          className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-semibold flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
        >
          <LifeBuoy className="w-3.5 h-3.5" />
          SOS
        </button>
      </div>

      {/* Mood pills */}
      <div className="grid grid-cols-5 gap-1.5">
        {MOOD_OPTIONS.map((m) => {
          const selected = mood === m.val;
          return (
            <button
              key={m.val}
              type="button"
              onClick={() => setMood(m.val)}
              className={`py-2 px-1 rounded-xl border text-[10px] font-semibold text-center spring-transition active:scale-95 cursor-pointer ${
                selected
                  ? 'bg-zinc-100 border-white text-zinc-950'
                  : 'bg-[#09090b] border-[#222228] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div>{m.val}</div>
              <div className="truncate opacity-80 mt-0.5">{m.label}</div>
            </button>
          );
        })}
      </div>

      {coach && (
        <div className="p-3 rounded-xl bg-[#09090b] border border-[#222228] space-y-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
            {coach.title}
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">{coach.text}</p>
        </div>
      )}

      {/* Stealth-protected 1-line note */}
      <form onSubmit={handleSave} className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            stealthMode && note
              ? '•••••• Note saved (Stealth protected — tap Stealth to reveal)'
              : '1 honest line on what is on your mind...'
          }
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] focus:border-zinc-500 focus:outline-none text-[16px] sm:text-xs text-zinc-100 placeholder:text-zinc-500"
        />
        <button
          type="submit"
          aria-label="Save check-in line"
          className="px-3 py-2 rounded-xl bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Save</span>
        </button>
      </form>
    </section>
  );
}
