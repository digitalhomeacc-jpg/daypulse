// The app's 24 screens. Each hub shows one section at a time: sections that stand side by side
// (Sleep · Readiness · All nights · Ideal day) switch in place with segmented chips, or with one
// compact dropdown when there are more than four. A drill-down section (one day, one metric, one
// exercise) is pushed as hub + section and keeps its own title, so ‹ Back still reads right.
// The sections are the old screens, unchanged (views register them in SECTIONS); every old id
// reaches its hub through SCREEN_ALIAS in nav.js.
import { SCREENS, SECTIONS, SCREEN_ALIAS, setOpenDD } from './nav.js';
import { dd, setOpen } from './dd.js';
import { h } from './core.js';

// hub id → { def: its default section, peers: sections that switch in place, more: drill-downs,
// carry: the params a switch keeps (the habit, the day) }.
export const HUBS = {
  day: { def: 'day', peers: ['day', 'blocks'], more: ['pday'], carry: ['d'] },
  flow: { def: 'flow', peers: ['flow', 'plan'], carry: [] },
  task: { def: 'task', more: ['ptimer'] },
  map24: { def: 'map24' },
  repeats: { def: 'repeats' },
  undo: { def: 'undo' },
  sleep: { def: 'sleep', peers: ['sleep', 'ready', 'nights', 'ideal'] },
  metrics: { def: 'metrics', more: ['metric'] },
  fuel: { def: 'fuel', peers: ['fuel', 'water', 'shop'] },
  gym: { def: 'gym', more: ['lift'] },
  weight: { def: 'weight' },
  // The habit's analysis pages (Day … Reduce) switch among themselves with their own chip row (aspectNav).
  watch: { def: 'watch', peers: ['watch', 'logs', 'quitplan', 'quitinfo'], more: ['hday', 'hwhen', 'htrig', 'heff', 'hgaps', 'hprog', 'hreduce', 'hcal'], carry: ['id'] },
  study: { def: 'study' },
  'sa-duty': { def: 'sa-duty', peers: ['sa-duty', 'rot'] },
  screen: { def: 'screen' },
  rules: { def: 'rules', peers: ['rules', 'ifs', 'playbooks'] },
  fitem: { def: 'fitem' },
  insights: { def: 'insights', peers: ['insights', 'self', 'consistency', 'hours', 'year', 'calendar', 'week', 'ach', 'fscore'], more: ['sa-day', 'sa-score', 'sa-best', 'sa-why', 'sa-reason', 'sa-trend', 'pattern', 'moment'] },
  patterns: { def: 'danger', peers: ['danger', 'triggers'], more: ['hour', 'trigger', 'factor', 'fday'] },
  journal: { def: 'journal', peers: ['journal', 'jstats'], more: ['jtheme'] },
  jday: { def: 'jday', peers: ['jday', 'sa-q'], carry: ['d'] },
  ctx: { def: 'ctx' },
  life: { def: 'people', peers: ['people', 'home'] },
  search: { def: 'search' },
};
// Short names for the switcher (the sections' own titles can be long or depend on params).
const LABEL = {
  day: 'Day', blocks: 'Time blocks', flow: 'Day', plan: 'Plan vs actual', sleep: 'Sleep', ready: 'Readiness', nights: 'All nights', ideal: 'Ideal day',
  fuel: 'Fuel', water: 'Water', shop: 'Shopping', watch: 'Overview', hwhen: 'When', htrig: 'Triggers', heff: 'What works', hgaps: 'Gaps',
  hprog: 'Progress', hreduce: 'Cut down', hcal: 'Calendar', logs: 'All logs', quitplan: 'Quit plan', quitinfo: 'Research',
  'sa-duty': 'Duty', rot: 'Rotations', rules: 'Rules', ifs: 'If–then plans', playbooks: 'Playbooks',
  insights: 'Dashboard', self: 'Self-analysis', consistency: 'Consistency', hours: 'Your week', year: 'Year', calendar: 'Calendar', week: 'Week',
  ach: 'Achievements', fscore: 'Focus score', danger: 'Danger hours', triggers: 'Triggers', journal: 'Journal', jstats: 'Stats',
  jday: 'Entry', 'sa-q': 'Questions', people: 'People', home: 'Home',
};
const secOf = (hub, p) => { const H = HUBS[hub], all = [H.def, ...(H.peers || []), ...(H.more || [])]; return all.includes(p?.sec) ? p.sec : H.def; };
const plain = s => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
function switcher(hub, p, k) {
  const H = HUBS[hub]; if (!H.peers || !H.peers.includes(k)) return '';
  const keep = {}; for (const c of H.carry || []) if (p?.[c] != null) keep[c] = p[c];
  const dp = s => h(JSON.stringify(s === H.def ? keep : { ...keep, sec: s }));
  const lbl = s => LABEL[s] || plain(SECTIONS[s]?.title(keep)) || s;
  const btn = (s, cls) => `<button class="${cls}${s === k ? ' on' : ''}" data-act="s-rep" data-s="${hub}" data-p="${dp(s)}" aria-pressed="${s === k}">${h(lbl(s))}</button>`;
  if (H.peers.length <= 4) return `<div class="tabsx hub-seg" role="tablist" data-key="hub-${hub}">${H.peers.map(s => btn(s, 'chip hub-o')).join('')}</div>`;
  return `<div class="hub-dd" data-key="hub-${hub}">${dd(`hub:${hub}`, `<span class="hub-cur">${h(lbl(k))}</span>`, `<div class="chips flat">${H.peers.map(s => btn(s, 'chip')).join('')}</div>`, { sub: 'Section' })}</div>`;
}
for (const [id, H] of Object.entries(HUBS)) {
  const S_ = p => SECTIONS[secOf(id, p)];
  SCREENS[id] = {
    title: p => S_(p)?.title(p) ?? '',
    action: p => S_(p)?.action?.(p) || '',
    render: p => { const k = secOf(id, p); return switcher(id, p, k) + (SECTIONS[k]?.render(p) ?? ''); },
  };
}
setOpenDD(k => setOpen(k, true));
// Switching section closes the dropdown it was picked from.
document.addEventListener('click', e => { const b = e.target.closest?.('.hub-dd [data-act="s-rep"]'); if (b) setOpen(`hub:${b.dataset.s}`, false); }, true);

// Self-check while developing: every alias lands on a real hub section.
export function hubProblems() {
  const out = [];
  for (const [id, H] of Object.entries(HUBS)) for (const s of [H.def, ...(H.peers || []), ...(H.more || [])]) if (!SECTIONS[s]) out.push(`${id}: no section ${s}`);
  for (const [old, a] of Object.entries(SCREEN_ALIAS)) {
    if (!Array.isArray(a)) { if (!SECTIONS[old]) out.push(`${old}: no section`); continue; }
    if (!SCREENS[a[0]]) out.push(`${old}: no hub ${a[0]}`);
    else if (a[1].sec && secOf(a[0], a[1]) !== a[1].sec) out.push(`${old}: ${a[0]} has no section ${a[1].sec}`);
  }
  const used = new Set(Object.values(HUBS).flatMap(H => [H.def, ...(H.peers || []), ...(H.more || [])]));
  for (const s of Object.keys(SECTIONS)) if (!used.has(s) && !(SCREEN_ALIAS[s] && !Array.isArray(SCREEN_ALIAS[s]))) out.push(`section ${s} is in no hub`);
  return out;
}
