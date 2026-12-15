// Undo history: the last 15 changes made by a tap this session, newest first. Undo takes back the
// newest one; tap again for the one before. Kept in memory only: closing the app clears it.
import { h, undoStack } from '../core.js';
import { SCREENS, push } from '../nav.js';
import { ACT } from '../act.js';
import { card, note } from './kit.js';

const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
SCREENS.undo = {
  title: () => 'Undo history',
  render() {
    const L = undoStack.slice().reverse();
    return `${L.length ? `<button class="btn primary block" data-act="undo-last" data-key="un-b" style="margin-bottom:12px">↶ Undo: ${h(L[0].label)}</button>
      <div class="card flush" data-key="un-l">${L.map((u, i) => `<div class="row" data-key="un-${u.at}-${i}"><span class="em">${i ? '·' : '↶'}</span><span class="grow"><div class="t">${h(u.label)}</div><div class="s">${ago(u.at)}${i ? '' : ' · next to undo'}</div></span></div>`).join('')}</div>`
      : card('<p class="hint" style="margin:0">Nothing to undo yet. Every change you make by a tap shows up here, newest first.</p>', 'un-0')}
      ${note('Undo takes back only what that tap changed, and leaves alone anything that has changed since (a sync from another device, a timer, a Shortcut). Kept until you close the app.')}`;
  },
};
ACT['undo-open'] = () => push('undo');
ACT['undo-last'] = () => import('../main.js').then(m => m.undoNow());
