import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, History as HistoryIcon, RotateCcw, Search, Undo2 } from 'lucide-react';
import {
  formatHistoryDayHeading,
  formatHistoryStamp,
  localDayFromIso,
} from '../../lib/history';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import type { HistoryAction, HistoryEntry, HistoryKind } from '../../types';
import { BottomSheet } from '../ui/BottomSheet';

const ACTION_META: Record<
  HistoryAction,
  { label: string; icon: string; badgeCls: string; borderCls: string }
> = {
  create: {
    label: 'Added',
    icon: '＋',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    borderCls: 'border-[#222228]',
  },
  done: {
    label: 'Done',
    icon: '✓',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    borderCls: 'border-[#222228]',
  },
  edit: {
    label: 'Changed',
    icon: '✎',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    borderCls: 'border-[#222228]',
  },
  delete: {
    label: 'Deleted',
    icon: '✕',
    badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    borderCls: 'border-rose-500/25',
  },
  undone: {
    label: 'Undone',
    icon: '↺',
    badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    borderCls: 'border-rose-500/25',
  },
  bulk: {
    label: 'Bulk',
    icon: '⇅',
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    borderCls: 'border-sky-500/25',
  },
};

const KIND_LABELS: Record<HistoryKind, string> = {
  floor: 'Floor & Mood',
  moment: 'Moment',
  meal: 'Meal',
  health: 'Health',
  control: 'Control',
  debrief: 'Debrief',
  pg27: 'PG27',
  settings: 'Settings',
  other: 'Other',
};

const FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'floor', label: 'Floor' },
  { id: 'moment', label: 'Moments' },
  { id: 'health', label: 'Health & Meals' },
  { id: 'control', label: 'Control' },
  { id: 'pg27', label: 'PG27' },
  { id: 'settings', label: 'Settings' },
];

function redactField(
  entry: HistoryEntry,
  field: string,
  val: string | null | undefined,
  stealthMode: boolean
): string {
  if (val == null || val === '') return '–';
  if (stealthMode && entry.privateFields?.includes(field)) return '••••••';
  return val;
}

function visibleTitle(entry: HistoryEntry, stealthMode: boolean): string {
  if (stealthMode && entry.isPrivate && entry.stealthTitle) return entry.stealthTitle;
  return entry.title;
}

function DiffTable({
  entry,
  stealthMode,
}: {
  entry: HistoryEntry;
  stealthMode: boolean;
}) {
  if (entry.action === 'bulk') return null;
  const before = entry.before || {};
  const after = entry.after || {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];

  if (entry.action === 'create' || (entry.action === 'done' && !entry.before)) {
    const rows = keys.filter((k) => after[k]);
    if (rows.length === 0) return null;
    return (
      <div className="rounded-xl bg-[#09090b] border border-[#222228] overflow-hidden text-[11px]">
        <table className="w-full border-collapse">
          <tbody>
            {rows.map((k) => (
              <tr key={k} className="border-b border-[#18181d] last:border-b-0">
                <th className="text-left font-medium text-zinc-500 px-2.5 py-1.5 w-24 align-top">
                  {k}
                </th>
                <td className="text-zinc-200 px-2.5 py-1.5 break-words">
                  {redactField(entry, k, after[k], stealthMode)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (entry.action === 'delete' || (entry.action === 'undone' && !entry.after)) {
    const rows = keys.filter((k) => before[k]);
    if (rows.length === 0) return null;
    return (
      <div className="rounded-xl bg-[#09090b] border border-[#222228] overflow-hidden text-[11px]">
        <table className="w-full border-collapse">
          <tbody>
            {rows.map((k) => (
              <tr key={k} className="border-b border-[#18181d] last:border-b-0">
                <th className="text-left font-medium text-zinc-500 px-2.5 py-1.5 w-24 align-top">
                  {k}
                </th>
                <td className="text-rose-300/80 line-through px-2.5 py-1.5 break-words">
                  {redactField(entry, k, before[k], stealthMode)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const changed = keys.filter((k) => (before[k] ?? null) !== (after[k] ?? null));
  if (changed.length === 0) return null;

  return (
    <div className="rounded-xl bg-[#09090b] border border-[#222228] overflow-hidden text-[11px]">
      <table className="w-full border-collapse table-fixed">
        <thead>
          <tr className="border-b border-[#222228] text-[9px] font-mono uppercase tracking-wider text-zinc-500">
            <th className="text-left px-2.5 py-1 w-20">Field</th>
            <th className="text-left px-2 py-1">Before</th>
            <th className="text-left px-2 py-1">After</th>
          </tr>
        </thead>
        <tbody>
          {changed.map((k) => (
            <tr key={k} className="border-b border-[#18181d] last:border-b-0">
              <th className="text-left font-medium text-zinc-500 px-2.5 py-1.5 align-top break-words">
                {k}
              </th>
              <td className="text-rose-300/80 px-2 py-1.5 align-top break-words">
                {redactField(entry, k, before[k], stealthMode)}
              </td>
              <td className="text-emerald-300 px-2 py-1.5 align-top break-words">
                {redactField(entry, k, after[k], stealthMode)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HistorySheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const history = useDayPulseStore((s) => s.history);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const undoStack = useDayPulseStore((s) => s.undoStack);
  const undoLast = useDayPulseStore((s) => s.undoLast);
  const revertHistoryEntry = useDayPulseStore((s) => s.revertHistoryEntry);

  const open = sheet.type === 'history';
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveKey(sheet.filterKey || null);
    setQuery('');
  }, [open, sheet]);

  const filtered = useMemo(() => {
    if (activeKey) {
      return history.filter((e) => e.key === activeKey);
    }
    const q = query.trim().toLowerCase();
    return history.filter((e) => {
      if (filter !== 'all') {
        if (filter === 'health') {
          if (e.kind !== 'health' && e.kind !== 'meal') return false;
        } else if (filter === 'floor') {
          if (e.kind !== 'floor' && e.kind !== 'debrief') return false;
        } else if (e.kind !== filter) {
          return false;
        }
      }
      if (!q) return true;
      const t = visibleTitle(e, stealthMode);
      const safeBefore = Object.entries(e.before || {}).map(([k, v]) =>
        redactField(e, k, v, stealthMode)
      );
      const safeAfter = Object.entries(e.after || {}).map(([k, v]) =>
        redactField(e, k, v, stealthMode)
      );
      return JSON.stringify([t, e.sub, e.action, KIND_LABELS[e.kind], safeBefore, safeAfter])
        .toLowerCase()
        .includes(q);
    });
  }, [history, activeKey, filter, query, stealthMode]);

  const sliced = filtered.slice(0, 250);
  const latestUndo = undoStack[0];

  // Group into day headers cleanly
  const grouped: Array<{ day: string; heading: string; items: HistoryEntry[] }> = [];
  for (const item of sliced) {
    const day = activeKey ? 'single' : localDayFromIso(item.at);
    const lastGroup = grouped[grouped.length - 1];
    if (!lastGroup || lastGroup.day !== day) {
      grouped.push({
        day,
        heading: activeKey ? '' : formatHistoryDayHeading(item.at),
        items: [item],
      });
    } else {
      lastGroup.items.push(item);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title={activeKey ? 'Item History' : 'Change History'}
      subtitle={
        activeKey
          ? visibleTitle(sliced[0] || ({ title: activeKey, isPrivate: false } as HistoryEntry), stealthMode)
          : `${history.length} change${history.length === 1 ? '' : 's'} recorded · before & after diff`
      }
    >
      <div className="space-y-3">
        {/* Top Undo bar */}
        {latestUndo && (
          <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300">
                Latest Action ({undoStack.length} step{undoStack.length === 1 ? '' : 's'} in undo stack)
              </div>
              <div className="text-xs font-semibold text-white truncate">{latestUndo.label}</div>
            </div>
            <button
              type="button"
              onClick={() => undoLast()}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo Last
            </button>
          </div>
        )}

        {/* Back to all changes or Search + Filters */}
        {activeKey ? (
          <button
            type="button"
            onClick={() => setActiveKey(null)}
            className="px-3 py-1.5 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Changes
          </button>
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search changes (e.g. floor, shake, duty)..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white placeholder:text-zinc-500"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold shrink-0 cursor-pointer ${
                      active
                        ? 'bg-zinc-100 border-white text-zinc-950'
                        : 'bg-[#09090b] border-[#222228] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* History feed */}
        {sliced.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#09090b] border border-[#222228] text-center space-y-2">
            <HistoryIcon className="w-6 h-6 text-zinc-500 mx-auto" />
            <div className="text-xs font-semibold text-zinc-200">
              {history.length === 0 ? 'No changes logged yet' : 'No matching changes'}
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Every Floor check, meal, moment, Watch update, PG27 sync, and edit shows up here with exact timestamps and before/after values.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map((group) => (
              <div key={group.day} className="space-y-2">
                {group.heading && (
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 pt-1">
                    {group.heading}
                  </div>
                )}

                {group.items.map((entry) => {
                  const meta = ACTION_META[entry.action] || ACTION_META.edit;
                  const title = visibleTitle(entry, stealthMode);
                  const laterForKey = history.filter((x) => x.key === entry.key && x.at > entry.at);
                  const deletedLater =
                    entry.action !== 'delete' && entry.action !== 'undone'
                      ? laterForKey.find((x) => x.action === 'delete')
                      : null;
                  const editsLater = laterForKey.filter(
                    (x) => x.action === 'edit' || x.action === 'done' || x.action === 'undone'
                  ).length;
                  const canDrill = !activeKey && entry.key !== 'bulk';

                  return (
                    <div
                      key={entry.id}
                      onClick={() => {
                        if (canDrill) setActiveKey(entry.key);
                      }}
                      className={`p-3 rounded-2xl bg-[#16161b] border space-y-2 ${meta.borderCls} ${
                        canDrill ? 'cursor-pointer hover:border-zinc-700' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg border ${meta.badgeCls}`}
                          >
                            {meta.icon} {meta.label}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400">
                            {KIND_LABELS[entry.kind]}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                          {formatHistoryStamp(entry.at)}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white leading-snug">{title}</div>
                          {entry.sub && (
                            <div className="text-[11px] text-zinc-400 mt-0.5">{entry.sub}</div>
                          )}
                        </div>

                        {entry.hasRevert && entry.action !== 'bulk' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              revertHistoryEntry(entry.id);
                            }}
                            title="Restore state from before this change"
                            className="px-2.5 py-1 rounded-lg bg-[#09090b] hover:bg-[#1f1f27] border border-[#222228] text-[10px] font-semibold text-zinc-200 flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3 text-sky-400" />
                            Restore
                          </button>
                        )}
                      </div>

                      <DiffTable entry={entry} stealthMode={stealthMode} />

                      {(deletedLater || editsLater > 0) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {deletedLater && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/15 text-rose-300">
                              Deleted later · {formatHistoryStamp(deletedLater.at)}
                            </span>
                          )}
                          {editsLater > 0 && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                              Changed {editsLater}× later
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
