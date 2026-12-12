import type { DayPulsePersistedState } from '../types';
import { catDisplayName } from './analytics';
import { minsToHHMM, todayISO } from './dates';

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportMomentsCSV(state: DayPulsePersistedState): void {
  const headers = ['Date', 'Start', 'End', 'Duration_Mins', 'Activity', 'Group', 'Count', 'Trigger', 'Note'];
  const rows = state.logs
    .slice()
    .sort((a, b) => (a.date + minsToHHMM(a.startMin)).localeCompare(b.date + minsToHHMM(b.startMin)))
    .map((l) => {
      const cat = state.categories.find((c) => c.id === l.categoryId);
      const note = state.stealthMode && cat?.isPrivate ? '' : l.note || '';
      return [
        l.date,
        minsToHHMM(l.startMin),
        minsToHHMM(l.endMin),
        Math.max(0, l.endMin - l.startMin),
        catDisplayName(cat, state.stealthMode),
        cat?.group || '',
        l.count || '',
        l.trigger || '',
        note,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
  downloadFile(
    `daypulse_${todayISO()}.csv`,
    [headers.join(','), ...rows].join('\n'),
    'text/csv;charset=utf-8;'
  );
}

export function exportStateJSON(state: DayPulsePersistedState): void {
  downloadFile(
    `daypulse_backup_${todayISO()}.json`,
    JSON.stringify(state, null, 2),
    'application/json'
  );
}
