// Polish (9.17):
// • Text size: Standard, Large or Larger, for the whole app (pages and sheets).
// • Backup: a copy of everything to Files, and a reminder when the last one is a week old (a month
//   when cloud sync is on, since the cloud already keeps a copy).
import { S, h, today, addDays, plural, touch } from '../core.js';
import { haptic, toast } from '../ui.js';
import { SCREENS } from '../nav.js';
import { ACT, commit } from '../act.js';
import { group, row, note, card } from './kit.js';
import { FACTORS, metricOf, splitBy, showVal, strength } from '../analysis.js';
import * as sync from '../sync.js';
import { APP_VERSION } from '../version.js';

const isSnz = k => S.ui.snooze?.[k] > Date.now();
const snooze = (k, ms) => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; };

/* ---------- text size ---------- */
export const TEXT = [[0, 'Standard'], [1, 'Large'], [2, 'Larger']];
export function applyText() { const v = +S.settings.textSize || 0; if (v) document.documentElement.dataset.ts = String(v); else delete document.documentElement.dataset.ts; }
applyText();
ACT['ts'] = el => { S.settings.textSize = +el.dataset.v || 0; touch('settings'); applyText(); haptic(); commit(); };
export const textRow = () => `<div class="g-row"><span class="grow"><div class="g-t">Text size</div><div class="chips" style="padding:6px 0 0">${TEXT.map(([v, l]) => `<button class="chip${(+S.settings.textSize || 0) === v ? ' on' : ''}" data-act="ts" data-v="${v}">${l}</button>`).join('')}</div></span></div>`;

/* ---------- backup ---------- */
const DAY = 864e5;
export const backupAge = () => { const t = +S.settings.backupAt || 0; return t ? Math.floor((Date.now() - t) / DAY) : null; };
const backupDue = () => { const a = backupAge(), lim = sync.account() ? 30 : 7; if (a != null) return a >= lim; const st = S.settings.start; return !!st && st <= addDays(today(), -lim); };
// Everything, as one file to keep in Files (the share sheet: Save to Files, or send it to yourself).
// Must run inside the tap, so iOS lets the share sheet open.
export function backupNow() {
  const name = `daypulse-${today()}.json`, body = JSON.stringify({ ...S, ui: undefined, sync: undefined, backupOf: APP_VERSION.v }, null, 1);
  const done = how => { S.settings.backupAt = Date.now(); touch('settings'); commit(); toast(how === 'share' ? 'Backup saved. Next reminder in a week.' : `Backup downloaded: ${name}`); };
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); done('file'); };
  const file = typeof File === 'function' ? new File([body], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: name }).then(() => done('share')).catch(e => { if (e?.name !== 'AbortError') download(); });
  else download();
}
ACT['backup-now'] = () => backupNow();
export const backupLine = () => { const a = backupAge(); return a == null ? 'No backup yet' : a === 0 ? 'Last backup today' : `Last backup ${plural(a, 'day')} ago`; };

/* ---------- NOW ---------- */
export function polishMoves(add, d, H) {
  if (H >= 18 && H < 23 && backupDue() && !isSnz('backup')) {
    const a = backupAge();
    add({ k: `backup-${d}`, pri: 22, icon: '💾', tag: '20 seconds', title: 'Save a backup',
      why: `${a == null ? 'No copy of your data yet' : `Last backup ${plural(a, 'day')} ago`}. One file in Files keeps everything if this phone is lost or reset.`,
      go: ['Save backup', () => backupNow()], alt: ['Next week', () => { snooze('backup', 7 * DAY); commit(); }] });
  }
}
