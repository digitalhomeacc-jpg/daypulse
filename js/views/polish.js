// Polish (9.17):
// • Text size: Standard, Large or Larger, for the whole app (pages and sheets).
// • Backup: a copy of everything to Files, and a reminder when the last one is a week old (a month
//   when cloud sync is on, since the cloud already keeps a copy).
// • What helped: of the things you do on purpose (a top 3, the gym, a call, the shutdown, study),
//   which ones your better days actually had, from your own days only.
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

/* ---------- what helped ---------- */
// The metrics a better day shows up in, and the factors you can act on (not the weekend or duty).
const HM = ['score', 'study', 'slips', 'mood', 'screen'];
const CTL = new Set(['sleep', 'late', 'gym', 'gang', 'screen', 'study', 'fed', 'floor', 'pover', 'pscreen', 'pgang', 'top3', 'ppl', 'ifthen', 'pshut']);
export function helped(n = 60) {
  const out = [];
  for (const m of HM) {
    const M = metricOf(m); if (!M) continue;
    for (const F of FACTORS) {
      if (!CTL.has(F.id) || M.skip.includes(F.id)) continue;
      const s = splitBy(M, F, n); if (!s.ok || s.a === s.b) continue;
      const vals = [...s.A, ...s.B].map(p => p[1]), mu = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sd = Math.sqrt(vals.reduce((a, v) => a + (v - mu) ** 2, 0) / vals.length) || 1, eff = (s.a - s.b) / sd * M.good;
      if (strength(eff) === 'none' || !strength(eff)) continue;
      // The side that went better: the factor (yes) or its absence (no).
      const yes = eff > 0;
      out.push({ M, F, s, eff, yes, side: yes ? F.yes : F.no, good: yes ? s.a : s.b, bad: yes ? s.b : s.a, nGood: yes ? s.A.length : s.B.length, nBad: yes ? s.B.length : s.A.length });
    }
  }
  // One line per factor: its clearest effect.
  const best = new Map(); for (const x of out.sort((a, b) => Math.abs(b.eff) - Math.abs(a.eff))) if (!best.has(x.F.id)) best.set(x.F.id, x);
  return [...best.values()];
}
SCREENS.helped = {
  title: () => 'What helped',
  render() {
    const L = helped(), tracked = Object.keys(S.days).filter(d => d <= today() && d >= addDays(today(), -59) && Object.keys(S.days[d].c || {}).length).length;
    if (!L.length) return `${card(`<p style="margin:0"><b>Not enough days yet.</b></p><p class="hint" style="margin:6px 0 0">Each comparison needs at least 3 days with a thing and 3 without, over the last 60 days (${plural(tracked, 'day')} so far). Keep using the top 3, the shutdown, people and the gym, and this fills in.</p>`, 'hp-0')}
      ${note('Only your own days: no averages from other people, and nothing counted that you didn\'t log.')}`;
    const r = x => row({ id: 'factor', p: { m: x.M.id, f: x.F.id }, key: `hp-${x.F.id}`, icon: x.F.i, title: h(x.side),
      sub: `${h(x.M.n)}: <b class="good-t">${showVal(x.M, x.good)}</b> vs ${showVal(x.M, x.bad)} · ${x.nGood} vs ${x.nBad} days`, value: strength(x.eff) === 'strong' ? '<b class="good-t">Strong</b>' : '<span class="faint">Some</span>' });
    const act = L.filter(x => x.F.act), rest = L.filter(x => !x.F.act);
    return `${group('Your own moves', act.map(r), 'hp-act')}${group('Everything else that went with better days', rest.map(r), 'hp-rest')}
      ${note('Days with something vs days without it, over the last 60 days. "Strong" is a clear gap for your numbers; it shows what went together, which is a good hint, not proof. Tap one to see the days.')}`;
  },
};

/* ---------- NOW ---------- */
export function polishMoves(add, d, H) {
  if (H >= 18 && H < 23 && backupDue() && !isSnz('backup')) {
    const a = backupAge();
    add({ k: `backup-${d}`, pri: 22, icon: '💾', tag: '20 seconds', title: 'Save a backup',
      why: `${a == null ? 'No copy of your data yet' : `Last backup ${plural(a, 'day')} ago`}. One file in Files keeps everything if this phone is lost or reset.`,
      go: ['Save backup', () => backupNow()], alt: ['Next week', () => { snooze('backup', 7 * DAY); commit(); }] });
  }
}
