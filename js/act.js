// Tap and input handlers, registered by each view; main.js routes every event here.
import { save } from './core.js';
export const ACT = {}, INPUT = {}, CHANGE = {};
export const app = { render() {}, go() {} };
export const commit = () => { save(); app.render(); };
// The second half of a tap that runs after a sheet has slid away: main.js runs it inside the same
// Undo wrapper as a tap, so what it changes can be undone like anything else.
export const later = (label, fn, ms = 40) => setTimeout(() => (later.wrap || ((l, f) => f()))(label, fn), ms);
