// Your brief on Today: the three things your own data says most clearly right now.
import { h } from '../core.js';
import { go } from './kit.js';
import { brief } from '../brief.js';
import { MOODS } from './today.js';

export function briefCard(mood) {
  const L = brief(); if (!L.length) return '';
  return `<div class="card brief" data-key="brief"><div class="br-h"><b>Your brief</b><span class="faint small">from your own days</span>${mood ? `<button class="br-m" data-act="mood-again" aria-label="Change battery">${MOODS[mood - 1][1]}</button>` : ''}</div>
    ${L.map((x, i) => `<div class="br-r" data-key="br-${i}"><span class="em">${x.i}</span><p class="small">${x.t}</p>${x.act ? `<button class="btn sm" data-act="${x.act.a}" data-id="${h(x.act.id)}">${h(x.act.l)}</button>` : x.go ? `<button class="iconbtn sm br-go" ${go(x.go, x.p)} aria-label="More">›</button>` : ''}</div>`).join('')}</div>`;
}
