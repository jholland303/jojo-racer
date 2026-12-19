// Rewards. Racers start with 5 riders and 4 cars; every finished race unlocks the next one
// (the very first race unlocks two). Cars and riders take turns; one marked `finale` is always last.
// Progress is kept in this browser (the big screen). Cars the kids make are never locked.
import { RIDERS } from './riders.js';

export const START_RIDERS = ['jojo', 'dingo', 'barry', 'nono', 'g'];
export const START_CARS = ['b-racer', 'b-towtruck', 'b-buggy', 'b-skid']; // a pack car that `replaces` one of these starts open too

const KEY = 'jr-unlocks';
const fresh = () => ({ ids: [], races: 0, all: false });
let st = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.ids)) return { ...fresh(), ...s }; } catch {} return fresh(); })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

export function carOpen(c) {
  if (!c) return false;
  if (!c.builtin || st.all) return true;
  return [c.id, c.replaces].filter(Boolean).some((k) => START_CARS.includes(k) || st.ids.includes(k));
}
export function riderOpen(r) { return !!r && (st.all || START_RIDERS.includes(r.id) || st.ids.includes(r.id)); }

// everything still locked, in the order it will be won
export function lockedQueue(cars) {
  const lc = cars.filter((c) => c.builtin && !carOpen(c)), lr = RIDERS.filter((r) => !riderOpen(r));
  const q = [];
  for (let i = 0; i < Math.max(lc.length, lr.length); i++) {
    if (lc[i]) q.push({ kind: 'car', id: lc[i].id, name: lc[i].name, finale: !!lc[i].finale });
    if (lr[i]) q.push({ kind: 'rider', id: lr[i].id, name: lr[i].name, finale: !!lr[i].finale });
  }
  return [...q.filter((x) => !x.finale), ...q.filter((x) => x.finale)];
}

// call when a race finishes; returns what was just won
export function award(cars) {
  const n = st.races === 0 ? 2 : 1;
  st.races++;
  const won = lockedQueue(cars).slice(0, n);
  for (const it of won) st.ids.push(it.id);
  save();
  return won;
}

export const progress = {
  get races() { return st.races; },
  get all() { return st.all; },
  count(cars) {
    const total = cars.filter((c) => c.builtin).length + RIDERS.length;
    return { open: total - lockedQueue(cars).length, total };
  },
  setAll(v) { st.all = !!v; save(); },
  reset() { st = fresh(); save(); },
};
