// The ideal day, as a screen: when you get up, lights out, naps, and the day itself. The wake
// alarm (DoctorMe), the shutdown and the habit pace follow these times while it's on.
import { S, h, today, addDays, fmtDay, hm, touch } from '../core.js';
import { haptic, toast } from '../ui.js';
import { SCREENS } from '../nav.js';
import { ACT, CHANGE, commit } from '../act.js';
import { card, sec, note, group, row, stats } from './kit.js';
import { IDEAL0, ideal, wakeSkipped, wakeFor, baseWakeFor, lightsOutFor, sleepWindow, mm, morningRoutine, wakeTimes, wakeOffsets, MULTI_WAKE } from '../ideal.js';
import { dutyPlanned, pgDay } from '../pg27.js';

// Your copy of the plan, made on the first change (the written plan stays as it is).
const own = () => { if (!S.settings.ideal) S.settings.ideal = JSON.parse(JSON.stringify(IDEAL0)); return S.settings.ideal; };
const save = msg => { touch('settings'); haptic(); commit(); if (msg) toast(msg); };
const timeIn = (ch, v, data = '') => `<input class="in" type="time" data-ch="${ch}" ${data} value="${h(v || '')}" style="max-width:130px">`;
const dateIn = (ch, v, data = '') => `<input class="in" type="date" data-ch="${ch}" ${data} value="${h(v || '')}" style="max-width:170px">`;

const DUTY = [['7:15', 'Up. Water, 10 min outside, brush, shower'], ['7:45', 'Breakfast'], ['8:10', 'Revisions due, or 20 Q-bank'], ['9:00', 'Duty (Saturday to 1 pm). Q-bank in sets of 10 in quiet stretches'], ['1:00p', 'Lunch'], ['5:15p', 'Snack, a 20-min rest if you need it'], ['6:00p', 'Block 1: one lecture, two 50/10 sprints'], ['7:50p', 'Gym Mon, Wed, Fri; a walk on the other days'], ['8:00p', 'Order dinner'], ['8:45p', 'Dinner'], ['9:30p', 'Block 2: Q-bank on the same subject, then revisions due'], ['10:45p', 'Free hour'], ['11:45p', 'Close the day: PG27, Night Debrief, tomorrow\'s rule'], ['12:00a', 'Phone on the charger: Shutdown and Sleep start']];
const SUN = [['9:00', 'Study until 11 (the monthly grand test: 9 to 12:30)'], ['12:00p', 'Study until 1:30'], ['8:30p', 'Review the week']];

// Several alarms each morning, and every one that is armed in the next 24 hours, right here.
const offKey = L => L.join(',');
function wakeAlarmsHtml(I, tm) {
  const cur = offKey(wakeOffsets(I)), extra = S.settings.wakeExtra?.[tm] || [], now = Date.now();
  const armed = wakeTimes(4, now).filter(x => x.ms < now + 24 * 36e5);
  const dayName = ms => (new Date(ms).toDateString() === new Date(now).toDateString() ? 'Today' : 'Tomorrow');
  return `${sec('Multiple wake alarms', 'id-mw', 'rings every one, 2+ minutes apart')}${card(`
    <div class="chips flat" style="margin-bottom:10px">${MULTI_WAKE.map(([l, o]) => `<button type="button" class="chip${offKey(o) === cur ? ' on' : ''}" data-act="id-mw" data-o="${offKey(o)}">${h(l)}</button>`).join('')}
      <label class="chip tpick">+ Add alarm time<input type="time" data-ch="id-wx" aria-label="Extra wake alarm for tomorrow"></label></div>
    ${extra.length ? `<div class="chips flat" style="margin-bottom:10px">${extra.map(x => `<button type="button" class="chip on" data-act="id-wxdel" data-t="${h(x)}" aria-label="Remove ${h(x)}">Tomorrow ${h(hm(mm(x)))} ✕</button>`).join('')}</div>` : ''}
    <div class="lbl"><span>Armed in the next 24 hours</span></div>
    ${armed.length ? armed.map(x => `<div class="hstack" style="gap:8px;margin:4px 0"><b class="num" style="min-width:64px">${hm(x.m)}</b><span class="grow">${h(x.label)}</span><span class="faint small">${dayName(x.ms)}</span></div>`).join('') : '<p class="hint" style="margin:0">No wake alarm in the next 24 hours.</p>'}
    <button type="button" class="row tpick" style="margin-top:8px" data-act="id-g6"><span class="em">🛌</span><span class="grow"><div class="t">After a very late night, wait for 6 hours of sleep</div><div class="s">Off by default. Never on a duty morning.</div></span><span class="tgl${I.guard6h ? ' on' : ''}" aria-hidden="true"></span></button>`, 'id-mwc')}`;
}

SCREENS.ideal = { title: () => 'Ideal day', render() {
  const I = ideal(), t = today(), tm = addDays(t, 1), L = I || IDEAL0, mr = morningRoutine();
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i + 1));
  const steps = (k, ch) => (L[k] || []).map(([d, v], i) => `<div class="hstack" style="gap:8px;margin:6px 0" data-key="${k}-${i}">${dateIn(`${ch}-d`, d, `data-i="${i}"`)}${timeIn(`${ch}-t`, v, `data-i="${i}"`)}${(L[k] || []).length > 1 ? `<button class="minus" data-act="id-del" data-k="${k}" data-i="${i}" aria-label="Remove">✕</button>` : ''}</div>`).join('');
  return `${I ? stats([[hm(wakeFor(tm)), 'up tomorrow'], [hm(lightsOutFor(t) % 1440), 'lights out tonight'], [`${(sleepWindow(t) ?? 0).toFixed(1)}h`, 'in bed']]) : ''}
    ${group('', [row({ act: 'id-tog', key: 'id-on', icon: I ? '🌅' : '⏸', title: I ? 'On' : 'Off', sub: I ? 'The wake alarm, the shutdown and your pace follow these times.' : 'Off: the wake alarm uses its own time in DoctorMe Settings, the shutdown its own time.', value: I ? 'Turn off' : 'Turn on', chev: false })], 'id-t')}
    ${I ? wakeAlarmsHtml(I, tm) : ''}
    ${I ? group('The next 7 days', days.map(d => {
      const pd = pgDay(d), dp = dutyPlanned(d), att = pd?.att, ds = (pd?.duty?.segs || dp?.segs || [])[0];
      const wk = wakeFor(d), bw = baseWakeFor(d), adj = wk != null && bw != null && wk < bw;
      const dNote = att === 'leave' ? ' · on leave' : att === 'missed' ? ' · missed' : ds ? ` · duty ${hm(ds[0])}` : dp ? ' · duty' : '';
      return row({ act: 'id-skip', data: `data-d="${d}"`, key: `id-${d}`, icon: wakeSkipped(d) ? '🔕' : d === tm ? '⏰' : '·', title: fmtDay(d), sub: `Lights out the night before ${hm(lightsOutFor(addDays(d, -1)) % 1440)}${dNote}${adj ? ' · adjusted for duty' : ''}${S.settings.wakeSkip?.[d] ? ' · alarm off (tap to turn back on)' : wakeSkipped(d) ? ' · alarm off: night shift before' : ''}`, value: wakeSkipped(d) ? 'no alarm' : hm(wk) });
    }), 'id-7') : ''}
    ${sec('Wake time', 'id-w', 'one time, every day')}${card(`<p class="hint" style="margin:0">From each date on, until the next step.</p>${steps('wake', 'idw')}<button class="btn sm" data-act="id-add" data-k="wake" style="margin-top:4px">+ Step</button>
      <label class="field" style="margin:12px 0 0"><span>Sunday, up by</span>${timeIn('id-sun', L.sun)}</label>`, 'id-wc')}
    ${sec('Lights out', 'id-o', 'the night before each date')}${card(`${steps('out', 'ido')}<button class="btn sm" data-act="id-add" data-k="out" style="margin-top:4px">+ Step</button>
      <p class="hint" style="margin:8px 0 0">The phone goes on the charger 15 minutes before: that's the shutdown.</p>`, 'id-oc')}
    ${sec('Naps', 'id-n')}${card(`<div class="hstack" style="gap:10px"><label class="field" style="margin:0"><span>At most (min)</span><input class="in" type="number" min="5" max="60" data-ch="id-nm" value="${+L.napMax || 20}" style="max-width:90px"></label><label class="field" style="margin:0"><span>Done by</span>${timeIn('id-nb', L.napBy)}</label></div>`, 'id-nc')}
    ${group('The morning', [row({ id: mr ? 'repeats' : null, key: 'id-m', icon: '🌅', title: mr ? h(mr.name) : 'Made the first time you tap I\'m up', sub: mr ? `${(mr.steps || []).length} steps · starts when you tap I'm up on the alarm` : 'Water, 10 minutes outside, brush, shower: 30 minutes', chev: !!mr })], 'id-mg')}
    ${group('A duty day', DUTY.map(([a, b], i) => row({ key: `id-d${i}`, title: h(b), value: a })), 'id-dd')}
    ${group('Sunday', SUN.map(([a, b], i) => row({ key: `id-s${i}`, title: h(b), value: a })), 'id-sd')}
    ${note('A bad day: Low-Battery mode. The win is getting up on time, the 4 basics, block 1, and lights out. Everything else can wait for tomorrow.')}`;
} };

ACT['id-tog'] = () => { const I = own(); I.on = I.on ? 0 : 1; save(I.on ? 'Ideal day on: the alarm and the shutdown follow it.' : 'Ideal day off.'); };
ACT['id-add'] = el => { const I = own(), k = el.dataset.k, L = I[k] = I[k] || [], last = L[L.length - 1]; L.push([addDays(last?.[0] > today() ? last[0] : today(), 7), last?.[1] || (k === 'wake' ? '07:00' : '00:00')]); save(); };
ACT['id-del'] = el => { const I = own(), L = I[el.dataset.k] || []; if (L.length > 1) L.splice(+el.dataset.i, 1); save(); };
const setStep = (k, part) => el => { const I = own(), L = I[k] || [], i = +el.dataset.i; if (!L[i]) return; const v = el.value; if (part === 'd' ? !/^\d{4}-\d{2}-\d{2}$/.test(v) : mm(v) == null) return; L[i][part === 'd' ? 0 : 1] = v; L.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); save(); };
CHANGE['idw-d'] = setStep('wake', 'd'); CHANGE['idw-t'] = setStep('wake', 't');
CHANGE['ido-d'] = setStep('out', 'd'); CHANGE['ido-t'] = setStep('out', 't');
CHANGE['id-sun'] = el => { own().sun = mm(el.value) != null ? el.value : ''; save(); };
CHANGE['id-nm'] = el => { const v = Math.round(+el.value); if (v >= 5 && v <= 60) { own().napMax = v; save(); } };
CHANGE['id-nb'] = el => { if (mm(el.value) != null) { own().napBy = el.value; save(); } };
// Tap a day: its wake alarm off (a day off, after a night shift) or back on.
ACT['id-skip'] = el => { const d = el.dataset.d; if (!d) return; const W = S.settings.wakeSkip = { ...(S.settings.wakeSkip || {}) }; if (W[d]) delete W[d]; else W[d] = 1; for (const k of Object.keys(W)) if (k < today()) delete W[k]; touch('settings'); haptic(); commit(); toast(W[d] ? `No wake alarm on ${fmtDay(d)}` : `Wake alarm back on for ${fmtDay(d)}`); };

ACT['id-mw'] = el => { const o = String(el.dataset.o || '0').split(',').map(Number).filter(Number.isFinite); own().multiWake = o.length ? o : [0]; save(o.length > 1 ? `${o.length} wake alarms each morning` : 'One wake alarm'); };
ACT['id-g6'] = () => { const I = own(); I.guard6h = I.guard6h ? 0 : 1; save(I.guard6h ? 'Late nights now delay the alarm to 6 hours of sleep (not on duty mornings)' : 'The alarm rings at its time, always'); };
CHANGE['id-wx'] = el => {
  if (mm(el.value) == null) return;
  const tm = addDays(today(), 1), W = { ...(S.settings.wakeExtra || {}) };
  for (const k of Object.keys(W)) if (k < today()) delete W[k];
  W[tm] = [...new Set([...(W[tm] || []), el.value])].sort();
  S.settings.wakeExtra = W; save(`Extra alarm ${hm(mm(el.value))} tomorrow`);
};
ACT['id-wxdel'] = el => {
  const tm = addDays(today(), 1), W = { ...(S.settings.wakeExtra || {}) };
  W[tm] = (W[tm] || []).filter(x => x !== el.dataset.t); if (!W[tm].length) delete W[tm];
  S.settings.wakeExtra = W; save('Alarm removed');
};
