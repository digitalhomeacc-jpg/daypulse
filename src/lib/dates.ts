export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function offsetDateISO(baseISO: string, deltaDays: number): string {
  const [y, m, day] = baseISO.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, day || 1);
  d.setDate(d.getDate() + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatNiceDate(iso: string): string {
  const [y, m, day] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, day || 1).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(iso: string): string {
  const [y, m, day] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, day || 1).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatWeekdayShort(iso: string): string {
  const [y, m, day] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, day || 1).toLocaleDateString(undefined, { weekday: 'short' });
}

export function minsToHHMM(mins: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(mins)));
  if (clamped === 1440) return '23:59';
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

export function hhmmToMins(str: string): number {
  if (!str || !str.includes(':')) return 0;
  const [h, m] = str.split(':').map(Number);
  return Math.max(0, Math.min(1439, (h || 0) * 60 + (m || 0)));
}

export function formatDuration(totalMins: number): string {
  const m = Math.max(0, Math.round(totalMins));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h === 0 ? `${rem}m` : `${h}h ${rem}m`;
}

export function formatClockSec(totalSecs: number): string {
  const clamped = Math.max(0, Math.floor(totalSecs));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function nowMins(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

export function uid(): string {
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
