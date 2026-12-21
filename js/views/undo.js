// Change history (9.20): every change, newest first, kept on this phone. Taps, Shortcut logs,
// health data, timers that started themselves and syncs from your other device each get an entry:
// what changed, before → after. Any entry you made can be undone, however long ago, as long as
// nothing has changed the same thing since; undoing an undo puts the change back.
import { S, h, today, addDays, fmtDay, dayOf, clock, dur, habit, moment, showName, changeLog, undoEntry, lastUndoable, clearLog, maskV, restoreSync, syncRestorable } from '../core.js';
import { SCREENS, push } from '../nav.js';
import { ACT, app } from '../act.js';
import { openSheet, refreshSheet, closeSheet, toast, haptic } from '../ui.js';
import { card, note, group, row } from './kit.js';

const SRC = { tap: ['👆', 'by a tap'], shortcut: ['⚡', 'from a Shortcut'], link: ['🔗', 'from a link'], health: ['❤️', 'from Apple Health'], auto: ['⚙️', 'by the app'], sync: ['🔄', 'from your other device'], undo: ['↶', 'an undo'] };
const FILT = [['all', 'All'], ['tap', 'Taps'], ['shortcut', 'Shortcuts'], ['auto', 'Automatic'], ['sync', 'Other device'], ['undone', 'Undone']];
let filt = 'all', lim = 80, armed = false, openId = null;

/* ---------- each change, in words ---------- */
const LISTN = { floor: 'The Floor', zones: 'Room zones', am: 'AM skincare', pm: 'PM skincare', reps: 'Personality reps', moments: 'Categories', habits: 'Watchlist habits', foods: 'Foods', edge: 'Edge prompts', triggers: 'Triggers', swaps: 'Urge replacements', reset: 'Get-Up Reset', repeats: 'Repeats', people: 'People', routines: 'Routines' };
const FIELD = { name: 'name', alias: 'stealth name', icon: 'icon', color: 'colour', cap: 'daily cap', unit: 'unit', step: '+1 adds', xp: 'XP', cost: 'price', prices: 'prices', mins: 'minutes each', kind: 'good or bad', allow: 'daily allowance', archived: 'archived', plan: 'plan', at: 'time', v: 'amount', tr: 'what set it off', note: 'note', w: 'shared by', a: 'start', b: 'end', c: 'timer', p: 'protein', kcal: 'kcal', mood: 'battery', weight: 'weight', top: 'top 3', debrief: 'debrief', tasks: 'tasks', recap: 'recap', edge: 'edge', meas: 'measurements' };
const SET = { screenCap: 'Screen Time cap', sleepGoal: 'sleep goal', waterGoal: 'water goal', proteinGoal: 'protein goal', kcalGoal: 'kcal goal', weightGoal: 'weight goal', studyWeek: 'study hours a week', stealth: 'Stealth', privLocal: 'private notes stay on this phone', shutdown: 'shutdown time', mode: 'mode', start: 'start date', glass: 'glass size', noiseVol: 'noise volume', backTap2: 'Back Tap ×2', backTap3: 'Back Tap ×3', screenAsDrift: 'screen time counts as drift' };
const EVN = { water: 'Water', meal: 'Meal', urge_resisted: 'Beat an urge', screen_total: 'Screen Time', weight: 'Weight', shutdown: 'Shutdown', reset: 'Get-up reset', mood: 'Battery', app_open: 'App opened', app_close: 'App closed' };
const humanize = k => String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
const dayL = d => d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : fmtDay(d);
const when = ms => `${dayOf(ms) === today() ? '' : `${fmtDay(dayOf(ms))} `}${clock(ms)}`;
const KINDN = { good: 'good', neutral: 'neutral', bad: 'time sink' };
function val(v, f) {
  if (f === 'kind') return KINDN[v] || 'neutral';
  if (f === 'allow' && typeof v === 'number') return v ? dur(v) : 'none';
  if (v === undefined || v === null || v === '') return '—';
  if (v === true) return 'on'; if (v === false) return 'off';
  if (f === 'at' || f === 'a' || f === 'b') return typeof v === 'number' && v > 1e12 ? clock(v) : String(v);
  if (typeof v === 'number') return String(Math.round(v * 100) / 100);
  if (typeof v === 'string') return `"${v.length > 40 ? `${v.slice(0, 38)}…` : v}"`;
  if (Array.isArray(v)) return v.every(x => typeof x === 'number' || typeof x === 'string') && v.length <= 6 ? v.join(', ') : `${v.length} ${v.length === 1 ? 'item' : 'items'}`;
  return '…';
}
const ba = (b, a, f) => `${val(b, f)} → ${val(a, f)}`;
// An item's name from any list (or that day's tasks), stealth names kept.
function nameOf(id, d) {
  const t = (S.days[d]?.tasks || []).find(x => String(x.id) === id); if (t) return t.name;
  for (const L of Object.values(S.lists)) if (Array.isArray(L)) { const it = L.find(x => x && String(x.id) === id); if (it) return showName(it) || it.name; }
  return null;
}
const evName = e => { const hb = habit(e?.k), on = e?.k === 'urge_resisted' && habit(e.on); return hb ? showName(hb) : on ? `${e.sw === 'nrt' ? 'Gum instead' : 'Beat an urge'} · ${showName(on)}` : EVN[e?.k] || (e?.k ? humanize(e.k) : 'a log'); };
function evAmt(e) {
  const hb = habit(e.k); if (hb) return hb.unit === 'min' ? dur(+e.v || 0) : +e.v && +e.v !== 1 ? `×${e.v}` : '';
  if (e.k === 'water') return `${e.v} ml`; if (e.k === 'meal') return `${e.name ? `${e.name} · ` : ''}${e.p || 0} g protein`;
  if (e.k === 'screen_total') return dur(+e.v || 0); if (e.k === 'weight') return `${e.v} kg`;
  return '';
}
const CHK = { f: ['ticked', 'unticked'], x: ['skipped', 'unskipped'], t: ['done', 'not done'], r: ['done', 'not done'], reps: ['done', 'not done'], ppl: ['talked to', 'not talked to'], kit: ['packed', 'unpacked'] };
function checkLine(d, key, b, a) {
  const [pfx, ...rest] = key.split(':'), id = rest[rest.length - 1], nm = nameOf(id, d) || nameOf(rest.join(':'), d) || humanize(rest.join(':') || key);
  if (CHK[pfx]) return `${nm}: ${a ? CHK[pfx][0] : CHK[pfx][1]}`;
  if (pfx === 'if') return `If-then plan "${nm}": ${a === 1 ? 'followed' : a === 0 ? 'skipped' : 'cleared'}`;
  if (pfx === 'l') return `${nm}: moved ${a ? `to ${a}` : 'back to its own time'}`;
  if (pfx === 'v') return `${nm}: ${a === 'ok' ? 'on time' : a === 'late' ? 'late' : a === 'miss' ? 'missed' : a ? val(a) : 'unmarked'}`;
  if (pfx === 'vm') return `${nm}: started ${a ? `${a} min` : '—'} late`;
  return `${humanize(pfx)} · ${nm}: ${ba(b, a)}`;
}
export function describe(c) {
  const [k, id, f, ...more] = c.p, b = c.b, a = c.a;
  if ((k === 'events' || k === 'blocks') && !id && (Array.isArray(a) || Array.isArray(b))) {
    // The whole list in one change (the first log of an empty list, or the last one gone): name
    // what came and went by id, as a single log would be.
    const A = Array.isArray(a) ? a : [], B = Array.isArray(b) ? b : [], ids = L => new Set(L.map(x => x?.id));
    const add = A.filter(x => !ids(B).has(x?.id)), gone = B.filter(x => !ids(A).has(x?.id));
    const L = [...add.map(x => describe({ p: [k, `@${x.id}`], a: x })), ...gone.map(x => describe({ p: [k, `@${x.id}`], b: x }))];
    return L.length ? L.slice(0, 3).join(' · ') + (L.length > 3 ? ` +${L.length - 3}` : '') : `${k === 'events' ? 'Logs' : 'Timers'}: reordered`;
  }
  if (k === 'ai') return id ? `Coach text saved · ${fmtDay(id)}` : 'Coach text saved';
  if (k === 'events') {
    const e = (f ? null : a || b) || S.events.find(x => `@${x.id}` === id) || {};
    const amt = !f ? evAmt(a || b) : '', hb = habit(e.k);
    if (!f) return `${a ? '+' : '−'} ${evName(e)}${amt ? ` ${amt}` : ''} · ${e.at ? when(e.at) : ''}${a ? '' : ' (removed)'}`;
    if (f === 'note' && hb?.vault) return `${evName(e)} · note changed`;
    if (f === 'tr') { const T = x => (S.lists.triggers || []).find(t => t.id === x)?.name || (x ? humanize(x) : '—'); return `${evName(e)}${e.at ? ` ${clock(e.at)}` : ''}: what set it off ${T(b)} → ${T(a)}`; }
    return `${evName(e)}${e.at ? ` ${clock(e.at)}` : ''}: ${FIELD[f] || humanize(f)} ${ba(b, a, f)}`;
  }
  if (k === 'blocks') {
    const x = (f ? null : a || b) || S.blocks.find(y => `@${y.id}` === id) || {}, m = moment(x.c), nm = m ? showName(m) : 'Timer';
    if (!f) return `${a ? '+' : '−'} ${nm} ${x.a ? clock(x.a) : ''}${x.b ? `–${clock(x.b)}` : ' (running)'}${a ? '' : ' (removed)'}`;
    if (f === 'b') return `${nm} ${x.a ? clock(x.a) : ''}: ${b == null ? `stopped at ${clock(a)}` : a == null ? 'running again' : `ended ${clock(b)} → ${clock(a)}`}`;
    if (f === 'c') { const n2 = v => showName(moment(v)) || '—'; return `Timer ${x.a ? clock(x.a) : ''}: ${n2(b)} → ${n2(a)}`; }
    return `${nm} ${x.a ? clock(x.a) : ''}: ${FIELD[f] || humanize(f)} ${ba(b, a, f)}`;
  }
  if (k === 'days') {
    const d = id, dl = dayL(d);
    if (!f) { const x = a || b || {}, ks = Object.keys(x.c || {}), bits = [...ks.slice(0, 3).map(k => checkLine(d, k, a ? undefined : x.c[k], a ? x.c[k] : undefined)), x.mood != null ? `battery ${x.mood}` : '', (x.tasks || []).length ? `${x.tasks.length} ${x.tasks.length === 1 ? 'task' : 'tasks'}` : ''].filter(Boolean);
      return `${dl}: ${bits.length ? bits.join(' · ') + (ks.length > 3 ? ` +${ks.length - 3}` : '') : a ? 'opened' : 'day cleared'}`; }
    if (f === 'c') { if (!more.length) return `${dl}: checklist ${ba(b, a)}`; return `${dl} · ${checkLine(d, more.join(':'), b, a)}`; }
    if (f === 'tasks') { const tid = more[0]?.slice(1), t = (!more[1] && (a || b)) || (S.days[d]?.tasks || []).find(x => String(x.id) === tid) || {}; return more.length ? `${dl} · task "${t.name || '…'}"${more[1] ? `: ${FIELD[more[1]] || humanize(more[1])} ${ba(b, a, more[1])}` : a ? ' added' : ' removed'}` : `${dl}: tasks changed`; }
    if (f === 'debrief' || f === 'journal' || f === 'recap') return `${dl}: ${FIELD[f] || f}${more[0] ? ` · ${humanize(more[0])}` : ''} ${a == null ? 'cleared' : b == null ? 'written' : 'edited'}`;
    if (f === 'mood') return `${dl}: battery ${ba(b, a)}`;
    return `${dl}: ${FIELD[f] || humanize(f)}${more.length ? ` · ${more.map(humanize).join(' · ')}` : ''} ${ba(b, a)}`;
  }
  if (k === 'settings') return `Settings · ${SET[id] || humanize(id || 'all')}${f ? ` · ${humanize(f)}` : ''}: ${id === 'pinHash' ? (a ? 'PIN set' : 'PIN removed') : ba(b, a)}`;
  if (k === 'lists') {
    const ln = LISTN[id] || humanize(id || 'lists');
    if (!f) return `${ln}: ${a && b ? 'reordered or edited' : a ? 'added' : 'removed'}`;
    const it = (!more.length && (a || b)) || (S.lists[id] || []).find(x => `@${x.id}` === f) || {};
    const nm = showName(it) || it.name || '…';
    if (!more.length) return `${ln}: ${a ? 'added' : 'deleted'} "${nm}"`;
    const fld = more[0], hide = it.vault && fld === 'name';
    return `${ln} · ${nm}: ${FIELD[fld] || humanize(fld)} ${hide ? 'changed' : ba(b, a, fld)}`;
  }
  if (k === 'health') return `Health · ${dayL(id)}: ${f ? `${humanize(f)} ${ba(b, a)}` : a ? 'data added' : 'data removed'}`;
  if (k === 'weeks') return `Week review · ${fmtDay(id)}${f ? `: ${humanize(f)} ${ba(b, a)}` : ''}`;
  if (k === 'exp') return `Experiment ${a && !b ? 'started' : !a ? 'ended' : 'changed'}`;
  if (k === 'exps') return `Experiment results ${a ? 'saved' : 'removed'}`;
  if (k === 'actionMap') return `Action Button menu: ${id ? `${(a || b)?.label || 'item'} ${a && b ? 'edited' : a ? 'added' : 'removed'}` : 'changed'}`;
  return `${humanize(k)}${id ? ` · ${humanize(String(id).replace(/^@/, ''))}` : ''}${f ? ` · ${humanize(f)}` : ''}: ${ba(b, a)}`;
}
const lines = e => e.ch.map(c => { try { return maskV(describe(c)); } catch { return maskV(c.p.join(' · ')); } });

/* ---------- the screen ---------- */
const show = e => filt === 'all' || (filt === 'undone' ? !!e.undone : filt === 'auto' ? ['auto', 'health'].includes(e.src) : filt === 'tap' ? ['tap', 'undo', 'link'].includes(e.src) : e.src === filt);
SCREENS.undo = {
  title: () => 'Change history',
  render() {
    const L = changeLog(), all = L.slice().reverse(), list = all.filter(show), lu = lastUndoable();
    const have = new Set(all.map(e => e.src === 'health' ? 'auto' : ['undo', 'link'].includes(e.src) ? 'tap' : e.src));
    const chips = FILT.filter(([k]) => k === 'all' || (k === 'undone' ? all.some(e => e.undone) : have.has(k)));
    let lastD = '', cur = []; const out = [];
    const flush = () => { if (cur.length) out.push(group(dayL(lastD), cur, `ch-${lastD}`)); cur = []; };
    for (const e of list.slice(0, lim)) {
      const d = dayOf(e.at); if (d !== lastD) { flush(); lastD = d; }
      const ls = lines(e), [ic] = SRC[e.src] || SRC.auto, n = ls.length + (e.more || 0);
      cur.push(row({ act: 'ch-open', data: `data-v="${e.id}"`, key: `ch-${e.id}`, icon: ic, title: `${h(e.label)}${e.undone ? ' <small class="muted">· undone</small>' : ''}`, sub: `${clock(e.at)} · ${h((ls[0] || '').replace(`${dayL(d)} · `, '').replace(`${dayL(d)}: `, ''))}${n > 1 ? ` <span class="faint">+${n - 1} more</span>` : ''}`, chev: true, cls: e.undone ? 'dim' : '' }));
    }
    flush();
    return `${lu ? `<button class="btn primary block" data-act="undo-last" data-key="un-b" style="margin-bottom:12px">↶ Undo: ${h(lu.label)}</button>` : ''}
      ${all.length ? `<div class="chips flat" data-key="ch-f" style="margin-bottom:6px">${chips.map(([k, n]) => `<button class="chip${filt === k ? ' on' : ''}" data-act="ch-f" data-v="${k}" aria-pressed="${filt === k}">${n}</button>`).join('')}</div>` : ''}
      ${out.join('') || card(`<p class="hint" style="margin:0">${all.length ? 'Nothing here under this filter.' : 'No changes yet. Every change from now on shows up here: what it was, when, and what it changed, with Undo.'}</p>`, 'un-0')}
      ${list.length > lim ? `<button class="btn block" data-act="ch-more" data-key="ch-more" style="margin-top:10px">Show ${Math.min(100, list.length - lim)} more</button>` : ''}
      ${note(`${L.length ? `${L.length.toLocaleString('en-IN')} ${L.length === 1 ? 'change' : 'changes'} kept on this phone` : 'Kept on this phone'}, up to the last 1,500. Undo puts back only what that change did, and leaves alone anything that has changed since. Changes that came from your other device are undone on that device.`)}
      ${all.length ? `<button class="btn block danger" data-act="ch-clear" data-key="ch-clear" style="margin-top:6px">${armed ? 'Tap again to clear the history' : 'Clear history'}</button>` : ''}`;
  },
};

/* ---------- one change ---------- */
function sheet() {
  const e = changeLog().find(x => x.id === openId); if (!e) return '<div class="empty">This change is gone.</div>';
  const [ic, by] = SRC[e.src] || SRC.auto, ls = lines(e), u = e.undone ? changeLog().find(x => x.of === e.id && !x.undone) : null;
  return `<div class="shead"><h3>${ic} ${h(e.label)}</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
    <p class="lead">${dayL(dayOf(e.at))} · ${clock(e.at)} · ${by}${e.undone ? ` · undone ${when(e.undone)}` : ''}</p>
    <div class="card flush lst" data-key="chl">${ls.map((l, i) => `<div class="row lrow" data-key="chl-${i}"><span class="grow"><div class="t" style="font-weight:500">${h(l)}</div></span></div>`).join('')}${e.more ? `<div class="row lrow"><span class="grow muted">…and ${e.more} more</span></div>` : ''}</div>
    ${syncRestorable(e) ? `<p class="hint">This came from your other device. If it replaced your caps, foods, Floor or goals with old ones, put back what this phone had before it: only settings and lists, and only what hasn't changed since.</p><button class="btn primary block" data-act="ch-restore" data-v="${e.id}" data-key="ch-rs" style="margin-top:8px">↶ Put back this phone's settings and lists</button>`
      : e.big ? `<p class="hint">${e.src === 'sync' ? (e.restored ? 'Its settings and lists were put back.' : 'This came from your other device. Undo it there.') : 'Too big a change to undo from here.'}</p>`
      : e.undone ? (u ? `<button class="btn block" data-act="ch-undo" data-v="${u.id}" data-key="ch-redo" style="margin-top:12px">↷ Put it back</button>` : '')
      : `<button class="btn primary block" data-act="ch-undo" data-v="${e.id}" data-key="ch-un" style="margin-top:12px">↶ Undo this change</button>`}`;
}
ACT['undo-open'] = () => { filt = 'all'; lim = 80; armed = false; push('undo'); };
ACT['undo-last'] = () => import('../main.js').then(m => m.undoNow());
ACT['ch-f'] = el => { filt = el.dataset.v; lim = 80; haptic(); app.render(); };
ACT['ch-more'] = () => { lim += 100; app.render(); };
ACT['ch-open'] = el => { openId = el.dataset.v; armed = false; openSheet(sheet, { cls: 'tall' }); };
ACT['ch-restore'] = el => {
  const e = changeLog().find(x => x.id === el.dataset.v), r = restoreSync(e); haptic(1, 'undo');
  app.render(); refreshSheet();
  toast(!r ? 'Nothing to put back.' : r.n ? `Put back ${r.n} ${r.n === 1 ? 'thing' : 'things'}${r.skip ? ` · ${r.skip} changed since, left alone` : ''}. It syncs to your other devices.` : 'Everything here has changed since: nothing put back.');
};
ACT['ch-undo'] = el => {
  const e = changeLog().find(x => x.id === el.dataset.v), r = undoEntry(e); haptic(1, 'undo');
  if (!r) return toast('That one can\'t be undone.');
  const redo = e.src === 'undo';
  if (redo) { const o = changeLog().find(x => x.id === e.of); if (o) openId = o.id; }
  app.render(); refreshSheet();
  const what = redo ? e.label.replace(/^Undid: /, '') : e.label;
  toast(!r.n ? 'Everything it changed has changed again since: nothing undone.' : r.skip ? `${redo ? 'Put back' : 'Undone'}, except ${r.skip} ${r.skip === 1 ? 'part' : 'parts'} changed since: ${what}` : `${redo ? 'Put back' : 'Undone'}: ${what}`);
};
ACT['ch-clear'] = () => { if (!armed) { armed = true; app.render(); return; } armed = false; clearLog(); closeSheet(); app.render(); toast('Change history cleared'); };
