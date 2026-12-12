import { useState } from 'react';
import { CloudDownload, Copy, HardDrive, Link2, Upload } from 'lucide-react';
import { todayISO } from '../../lib/dates';
import {
  buildPg27DeepLinkSnippet,
  parsePg27TextPayload,
  scanSameOriginPg27,
} from '../../lib/pg27Bridge';
import { getSupabaseAccount, isSupabaseConfigured, pullPg27FromSupabase } from '../../lib/supabase';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function PgSyncSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const openSheet = useDayPulseStore((s) => s.openSheet);
  const pgSyncByDate = useDayPulseStore((s) => s.pgSyncByDate);
  const applyPg27Days = useDayPulseStore((s) => s.applyPg27Days);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const today = todayISO();
  const cur = pgSyncByDate[today];

  const [dutyHrs, setDutyHrs] = useState(cur?.dutyHrs ? String(cur.dutyHrs) : '');
  const [studyHrs, setStudyHrs] = useState(cur?.studyHrs ? String(cur.studyHrs) : '');
  const [sleepHrs, setSleepHrs] = useState(cur?.sleepHrs ? String(cur.sleepHrs) : '');
  const [pasteText, setPasteText] = useState('');
  const [busySupabase, setBusySupabase] = useState(false);

  const open = sheet.type === 'pg-sync';
  const account = getSupabaseAccount();
  const sbConfigured = isSupabaseConfigured();

  const copySafe = (txt: string, msg: string) => {
    navigator.clipboard?.writeText(txt).then(
      () => pushToast(msg, 'success'),
      () => pushToast('Copy manually from snippet', 'info')
    );
  };

  const handleSupabasePull = async () => {
    setBusySupabase(true);
    try {
      const { rows } = await pullPg27FromSupabase();
      if (rows.length === 0) {
        pushToast('No PG2027 duty/study/sleep rows found in Supabase yet', 'info');
      } else {
        applyPg27Days(rows, 'PG2027 Cloud');
        closeSheet();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Supabase sync failed', 'danger');
    } finally {
      setBusySupabase(false);
    }
  };

  const handleSameOriginScan = () => {
    const rows = scanSameOriginPg27();
    if (rows.length === 0) {
      pushToast('No pg27.v1 data on this origin yet — use Supabase Sync or Deep Link', 'info');
      return;
    }
    applyPg27Days(rows, 'PG2027 Same-Origin');
    closeSheet();
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const d = Number(dutyHrs) || 0;
    const st = Number(studyHrs) || 0;
    const sl = Number(sleepHrs) || 0;
    if (d <= 0 && st <= 0 && sl <= 0) {
      pushToast('Enter at least one non-zero hour', 'warn');
      return;
    }
    applyPg27Days([{ date: today, dutyHrs: d, studyHrs: st, sleepHrs: sl }], 'PG2027 Manual');
    closeSheet();
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parsePg27TextPayload(String(reader.result || ''));
      if (rows.length === 0) {
        pushToast('No valid PG2027 rows found in file', 'danger');
        return;
      }
      applyPg27Days(rows, 'PG2027 File');
      closeSheet();
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const history = Object.entries(pgSyncByDate)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 5);

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title="Sync from neetpg-2027 (PG27)"
      subtitle="Pull Duty Hours, Study Hours & Sleep without double-logging."
    >
      <div className="space-y-4">
        {/* 1. Primary: Shared Supabase Sync */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-sky-500/30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
              1 · Shared Supabase Sync (Primary)
            </span>
            <span className="text-[10px] font-mono text-zinc-400">
              {account ? account.email : sbConfigured ? 'Not signed in' : 'Offline Mode'}
            </span>
          </div>
          {account ? (
            <button
              type="button"
              disabled={busySupabase}
              onClick={handleSupabasePull}
              className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <CloudDownload className="w-4 h-4" />
              {busySupabase ? 'Pulling pg27_state...' : 'Pull Last 14 Days from PG27 Supabase'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openSheet({ type: 'settings' })}
              className="w-full py-2 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-sky-300 cursor-pointer"
            >
              Connect Supabase Account in Settings →
            </button>
          )}
        </div>

        {/* 2. Same-Origin + Deep-Link Bridge */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
            2 · Same-Origin &amp; Deep-Link Bridge (Zero Setup)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSameOriginScan}
              className="py-2 px-3 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
              Scan `pg27.v1` Storage
            </button>
            <button
              type="button"
              onClick={() =>
                copySafe(buildPg27DeepLinkSnippet(window.location.origin + window.location.pathname), 'PG27 deep-link snippet copied')
              }
              className="py-2 px-3 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-sky-400" />
              Copy Deep-Link Helper
            </button>
          </div>
          <p className="text-[10px] font-mono text-zinc-500 break-all">
            URL Handoff: ?pg_date=YYYY-MM-DD&amp;duty=6&amp;study=3.5&amp;sleep=7
          </p>
        </div>

        {/* 3. Quick Manual Sync */}
        <form onSubmit={handleManualSubmit} className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
            3 · Quick Manual Entry ({today})
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block space-y-1">
              <span className="text-[10px] text-zinc-400">Duty (hrs)</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="24"
                placeholder="6"
                value={dutyHrs}
                onChange={(e) => setDutyHrs(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] text-zinc-400">Study (hrs)</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="24"
                placeholder="3.5"
                value={studyHrs}
                onChange={(e) => setStudyHrs(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] text-zinc-400">Sleep (hrs)</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="20"
                placeholder="7"
                value={sleepHrs}
                onChange={(e) => setSleepHrs(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Apply Today’s PG27 Hours
          </button>
        </form>

        {/* 4. Multi-day JSON/CSV Import */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
              4 · Multi-Day JSON / CSV Import
            </span>
            <label className="px-2.5 py-1 rounded-lg bg-[#111114] border border-[#222228] text-[11px] font-semibold text-zinc-200 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3 h-3" />
              File
              <input type="file" accept=".json,.csv" onChange={handleFile} className="hidden" />
            </label>
          </div>
          <textarea
            rows={2}
            placeholder='Paste PG27 JSON or CSV (date,duty,study,sleep)...'
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
          />
          <button
            type="button"
            onClick={() => {
              const rows = parsePg27TextPayload(pasteText);
              if (rows.length === 0) {
                pushToast('Paste valid PG27 JSON or CSV', 'danger');
                return;
              }
              applyPg27Days(rows, 'PG2027 Import');
              setPasteText('');
              closeSheet();
            }}
            className="w-full py-2 rounded-xl bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-xs font-semibold text-zinc-200 cursor-pointer"
          >
            Import Pasted Payload
          </button>
        </div>

        {/* Recent Syncs */}
        {history.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Recent PG27 Syncs</div>
            {history.map(([d, v]) => (
              <div
                key={d}
                className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#09090b] border border-[#222228] text-[11px] font-mono"
              >
                <span className="text-zinc-300">{d}</span>
                <span className="text-sky-300">
                  Duty {v.dutyHrs}h · Study {v.studyHrs}h · Sleep {v.sleepHrs}h
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
