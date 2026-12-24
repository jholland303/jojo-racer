// Rewards. Racers start with 5 riders and 4 cars; every finished race unlocks the next one
// (the very first race unlocks two, and a car in BRINGS comes with its rider). Cars and riders take turns; one marked `finale` is always last.
// Progress is kept in this browser (the big screen). Cars the kids make are never locked.
import { RIDERS } from './riders.js';

export const START_RIDERS = ['jojo', 'dingo', 'barry', 'nono', 'g'];
export const START_CARS = ['b-racer', 'b-towtruck', 'b-buggy', 'b-skid']; // a pack car that `replaces` one of these starts open too
const BRINGS = { 'b-padre': 'quack', 'b-spider': 'baby' }; // car: the rider won in the same race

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

// everything still locked, in the order it will be won. The order is built from the full list,
// not from what is left, so winning something never reshuffles the rest.
export function lockedQueue(cars) {
  const lc = cars.filter((c) => c.builtin && ![c.id, c.replaces].some((k) => START_CARS.includes(k)));
  const brought = (c) => RIDERS.find((r) => r.id === BRINGS[c.id]);
  const lr = RIDERS.filter((r) => !START_RIDERS.includes(r.id) && !lc.some((c) => brought(c) === r));
  const q = [];
  const put = (kind, x, more) => q.push({ kind, id: x.id, name: x.name, finale: !!x.finale, ...more });
  for (let i = 0; i < Math.max(lc.length, lr.length); i++) {
    if (lc[i]) {
      put('car', lc[i]);
      if (brought(lc[i])) put('rider', brought(lc[i]), { finale: !!lc[i].finale, bonus: !carOpen(lc[i]) });
    }
    if (lr[i]) put('rider', lr[i]);
  }
  const left = q.filter((x) => (x.kind === 'car' ? !carOpen(cars.find((c) => c.id === x.id)) : !riderOpen(x)));
  return [...left.filter((x) => !x.finale), ...left.filter((x) => x.finale)];
}

// call when a race finishes; returns what was just won
export function award(cars) {
  let n = st.races === 0 ? 2 : 1;
  st.races++;
  const won = [];
  for (const it of lockedQueue(cars)) { if (!it.bonus && n-- === 0) break; won.push(it); }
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
