// Packs: extra built-in cars and riders loaded at run time, so a family can keep characters
// that must not be in the public code (a "family pack"). A pack is a JS module:
//
//   export const info = { name: 'My family pack', version: 1 };
//   export default function (api) {
//     api.addStyle('myStyle', (K, color) => { ...build with K (see cars.js kit())...; return { y, z }; });
//     api.addCars([{ id: 'b-mine', name: 'My Car', color: 0xff0000, style: 'myStyle', stats: { speed: 1, turn: 1 }, replaces: 'b-racer' }]);
//     api.addRiders({ myrider: { name, blurb, skin, shirt, hold, ... } }, 'jojo');   // see riders.js DEFS; hold() returns a model for the right hand
//     api.setScores([{ name: 'Mia', pts: 12 }]);   // starting scores for the leaderboard
//   }
//
// Where packs come from: a file picked on this computer (kept in this browser), or the family
// account's pack in Supabase (family members only). Both are optional.
import * as THREE from 'three';
import { CAR_KIT, addStyle } from './cars.js';
import { RIDER_KIT, addRiders } from './riders.js';
import { setStart } from './scores.js';

const LOCAL = 'jr-family-pack';
const loaded = new Set();

// Runs a pack's code. Returns { name, cars, riders } or throws a readable error.
export async function runPack(code, garage) {
  const key = code.length + ':' + code.slice(0, 200) + code.slice(-200);
  if (loaded.has(key)) return null;
  if (!/export\s+default/.test(code)) throw new Error('That is not a Jojo Racer pack file.');
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  let mod;
  try { mod = await import(url); } catch (e) { throw new Error('The pack file is broken: ' + e.message); } finally { URL.revokeObjectURL(url); }
  const cars = [], riders = {};
  let after;
  await mod.default({
    THREE,
    car: { ...CAR_KIT, THREE },
    rider: RIDER_KIT,
    addStyle,
    setScores: setStart,
    addCars: (list) => cars.push(...list),
    addRiders: (defs, a) => { Object.assign(riders, defs); after = after || a; },
  });
  if (Object.keys(riders).length) addRiders(riders, after);
  const n = cars.length ? garage.addBuiltins(cars) : 0;
  loaded.add(key);
  return { name: (mod.info && mod.info.name) || 'Family pack', cars: n, riders: Object.keys(riders).length };
}

export const localPack = {
  get: () => localStorage.getItem(LOCAL),
  set: (code) => localStorage.setItem(LOCAL, code),
  clear: () => localStorage.removeItem(LOCAL),
};
