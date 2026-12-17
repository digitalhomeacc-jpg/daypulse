// Calendar & Reminders: the slim line on Today (what's on your calendar next) and its Settings sheet.
import { S, h, today, hm, minOfDay, touch } from '../core.js';
import { haptic, openSheet } from '../ui.js';
import { ACT, CHANGE, commit } from '../act.js';
import { go } from './kit.js';
import { calEvents, calKind, calState, calAt, calSync, calBlocks } from '../cal.js';

// Today: the rest of today's calendar in one line (tap for Flow). Nothing when there's nothing.
export function calStrip(d = today()) {
  if (!S.settings.calRead || d !== today()) return '';
  const M = minOfDay(Date.now()), L = calEvents(d).filter(e => e.all || e.at + e.len > M).slice(0, 3);
  if (!L.length) return '';
  const one = e => `${calKind(e) === 'duty' ? '🩺' : calKind(e) === 'exam' ? '📝' : ''}<b>${h(e.t)}</b> <span class="faint num">${e.all ? 'all day' : e.at <= M ? `now · till ${hm((e.at + e.len) % 1440)}` : hm(e.at)}</span>`;
  return `<button class="card tap cal-s" data-key="cal-s" ${go('flow')}><span class="em">📅</span><span class="grow small">${L.map(one).join(' · ')}</span></button>`;
}

const word = s => ({ ok: 'Allowed', ask: 'Not asked yet', denied: 'Not allowed: turn it on in iPhone Settings → Privacy & Security', write: 'Add-only access: allow Full Access in iPhone Settings → Privacy & Security' }[s] || 'Opens in the DoctorMe app');
export function calView() {
  const st = calState(), on = k => S.settings[k] ? 'checked' : '';
  const tog = (k, t, s) => `<label class="toggle"><input type="checkbox" data-ch="cal-set" data-k="${k}" ${on(k)}><span><b>${t}</b><br><small class="faint">${s}</small></span></label>`;
  const n = S.settings.calWrite ? calBlocks().length : 0;
  return `<div class="shead"><button class="navbtn" data-act="s-main">‹ Settings</button><h3>Calendar & Reminders</h3><span></span></div>
    <div class="lbl">Calendar · ${h(word(st.cal))}</div>
    <div class="card">${tog('calRead', 'Show my calendar in DayPulse', 'Duty rosters, exams and classes appear in Flow and on Today; the coach knows about them.')}
      ${tog('calWrite', 'Put my plan on the calendar', `Today's and tomorrow's timed to-dos and PG27 study blocks go on a "DayPulse" calendar${n ? ` (${n} now)` : ''}, so the Calendar app and your Watch show them.`)}</div>
    <div class="lbl">Reminders · ${h(word(st.rem))}</div>
    <div class="card">${tog('remSync', 'Sync to-dos with Reminders', 'Today\'s to-dos sit in a "DayPulse" list. Tick either one and the other ticks; a reminder added there (Siri, your Watch, a Mac) lands on today.')}</div>
    <p class="hint">Works with a free Apple ID. Nothing private goes out: the private habit and anything named like it stay in the app.${calAt() ? ` Last synced ${hm(minOfDay(calAt()))}.` : ''}</p>
    ${S.settings.calRead || S.settings.calWrite || S.settings.remSync ? '<button class="btn sm" data-act="cal-now">Sync now</button>' : ''}`;
}
CHANGE['cal-set'] = el => { S.settings[el.dataset.k] = el.checked; touch('settings'); haptic(); commit(); if (el.checked) calSync({ ask: true }); };
ACT['cal-now'] = () => { haptic(); calSync({ ask: true }); };
ACT['s-cal'] = () => openSheet(calView);
