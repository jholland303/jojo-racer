// Optional family login (Supabase) to keep cars across computers and visits.
// One login on the big-screen computer saves the whole garage for that account.
import { SUPABASE_URL, SUPABASE_KEY, AI_FUNCTION } from './config.js';

const BUCKET = 'cars';
const listeners = [];
export const cloud = { enabled: false, user: null, role: null, onAuth: (f) => listeners.push(f) };
// role: 'owner' | 'family' | null. Only family members (added by the owner) can save cars, get the family pack and use the AI designer.
const emit = () => listeners.forEach((f) => { try { f(cloud.user); } catch (e) { console.warn(e); } });

const toRow = (rec) => ({
  id: rec.id, name: rec.name, kind: rec.kind === 'recipe' ? 'recipe' : 'scan', mode: rec.mode || null,
  clean: rec.clean === false ? false : null, front_yaw: rec.frontYaw ?? null, recipe: rec.text || null, created_at: rec.createdAt || Date.now(),
});
const fromRow = (r) => {
  const rec = { id: r.id, name: r.name, frontYaw: r.front_yaw, createdAt: Number(r.created_at), cloud: true };
  if (r.kind === 'recipe') Object.assign(rec, { kind: 'recipe', text: r.recipe });
  else Object.assign(rec, { mode: r.mode || 'scan', ...(r.clean === false ? { clean: false } : {}) });
  return rec;
};

function supabaseBackend(sb) {
  const path = (rec) => `${cloud.user.id}/${rec.id}.glb`;
  return {
    async init() {
      const { data } = await sb.auth.getSession();
      cloud.user = data.session ? { id: data.session.user.id, email: data.session.user.email } : null;
      sb.auth.onAuthStateChange((ev, s) => {
        if (ev === 'PASSWORD_RECOVERY') { cloud.recovery = true; setTimeout(emit); }
        const u = s ? { id: s.user.id, email: s.user.email } : null;
        if ((u && u.id) !== (cloud.user && cloud.user.id)) { cloud.user = u; emit(); }
      });
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/confirm/i.test(error.message) ? 'Check your email and tap the link first.' : 'Wrong email or password.');
    },
    async signUp(email, password) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) throw new Error(error.message);
      return { needsConfirm: !data.session };
    },
    async signOut() { await sb.auth.signOut(); },
    async reset(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      if (error) throw new Error(error.message);
    },
    async setPassword(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw new Error(error.message); },
    async list() {
      const { data, error } = await sb.from('cars').select('*').order('created_at');
      if (error) throw error;
      const recs = data.map(fromRow);
      await Promise.all(recs.filter((r) => r.kind !== 'recipe').map(async (r) => {
        const { data: blob, error: e } = await sb.storage.from(BUCKET).download(path(r));
        if (e) { console.warn('missing scan file', r.name, e); r.broken = true; return; }
        r.buffer = await blob.arrayBuffer(); r.uploaded = true;
      }));
      return recs.filter((r) => !r.broken);
    },
    async put(rec) {
      if (rec.kind !== 'recipe' && !rec.uploaded) {
        const { error } = await sb.storage.from(BUCKET).upload(path(rec), new Blob([rec.buffer], { type: 'model/gltf-binary' }), { upsert: true, contentType: 'model/gltf-binary' });
        if (error) throw error;
        rec.uploaded = true;
      }
      const { error } = await sb.from('cars').upsert(toRow(rec));
      if (error) throw error;
      rec.cloud = true;
    },
    async del(rec) {
      const { error } = await sb.from('cars').delete().eq('id', rec.id);
      if (error) throw error;
      if (rec.kind !== 'recipe') await sb.storage.from(BUCKET).remove([path(rec)]);
    },
    async role() { const { data, error } = await sb.rpc('my_role'); if (error) throw error; return data || null; },
    async getPack() { const { data, error } = await sb.from('family_pack').select('code').eq('id', 1).maybeSingle(); if (error) throw error; return data ? data.code : null; },
    async setPack(code) { const { error } = await sb.from('family_pack').upsert({ id: 1, code, updated_at: new Date().toISOString() }); if (error) throw error; },
    async members() { const { data, error } = await sb.from('members').select('email, role').order('role').order('email'); if (error) throw error; return data; },
    async addMember(email) { const { error } = await sb.from('members').insert({ email: email.trim().toLowerCase() }); if (error) throw new Error(/duplicate/i.test(error.message) ? 'That email is already in the family.' : error.message); },
    async removeMember(email) { const { error } = await sb.from('members').delete().eq('email', email); if (error) throw error; },
    // the AI car designer, on the owner's OpenAI key (Supabase function car-chat; family only, daily cap)
    async aiChat(body) {
      const { data, error } = await sb.functions.invoke(AI_FUNCTION || 'car-chat', { body });
      if (error) {
        let msg = 'The AI designer is not answering. Try again in a minute.';
        try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
        throw new Error(msg);
      }
      return data;
    },
  };
}

// in-memory stand-in for tests (?mockcloud): any email, password "racer123"
function mockBackend() {
  const ls = (k, v) => (v === undefined ? JSON.parse(localStorage.getItem('jr-mock-' + k) || 'null') : localStorage.setItem('jr-mock-' + k, JSON.stringify(v)));
  window.__mockFiles = window.__mockFiles || {};
  return {
    async init() { cloud.user = ls('user'); },
    async signIn(email, pw) { if (pw !== 'racer123') throw new Error('Wrong email or password.'); cloud.user = { id: 'u-' + email, email }; ls('user', cloud.user); emit(); },
    async signUp(email, pw) { await this.signIn(email, pw); return { needsConfirm: false }; },
    async signOut() { cloud.user = null; ls('user', null); emit(); },
    async reset() {}, async setPassword() {},
    async list() { const rows = (ls('rows') || []).filter((r) => r.user === cloud.user.id); return rows.map((r) => { const rec = fromRow(r); if (rec.kind !== 'recipe') { rec.buffer = window.__mockFiles[r.id]; rec.uploaded = true; } return rec; }).filter((r) => r.kind === 'recipe' || r.buffer); },
    async put(rec) { if (rec.kind !== 'recipe') window.__mockFiles[rec.id] = rec.buffer; const rows = (ls('rows') || []).filter((r) => r.id !== rec.id); rows.push({ ...toRow(rec), user: cloud.user.id }); ls('rows', rows); rec.cloud = true; rec.uploaded = true; },
    async del(rec) { ls('rows', (ls('rows') || []).filter((r) => r.id !== rec.id)); },
    // members: the test owner is owner@example.com or test@example.com
    _members() { return ls('members') || [{ email: 'test@example.com', role: 'owner' }, { email: 'owner@example.com', role: 'owner' }]; },
    async role() { const m = this._members().find((x) => x.email === cloud.user.email); return m ? m.role : null; },
    async getPack() { return ls('pack'); },
    async setPack(code) { ls('pack', code); },
    async members() { return this._members(); },
    async addMember(email) { const m = this._members(); m.push({ email: email.toLowerCase(), role: 'family' }); ls('members', m); },
    async removeMember(email) { ls('members', this._members().filter((x) => x.email !== email)); },
    async aiChat(body) {
      const last = body.messages[body.messages.length - 1] || {};
      const car = { jojoracer: 1, name: 'Mock Rocket', bricks: [{ x: 0, y: 0, z: 0, w: 6, d: 12, h: 0.33, color: 'black', shape: 'tile' }, { x: 0, y: 0.33, z: 0, w: 6, d: 12, h: 1, color: 'blue' }, { x: 1, y: 1.33, z: 9, w: 4, d: 2, h: 1, color: 'glass', shape: 'slope' }], wheels: [{ z: 2, size: 'medium' }, { z: 10, size: 'medium' }], seat: { x: 3, z: 5 } };
      if (/done/i.test(last.text || '')) return { say: 'Here it is! Tap Add my car.', car, done: true };
      return { say: last.image ? 'Cool car! I made it blue. Want to change anything? Say DONE when it is ready!' : 'Here is a blue racer. Want to change anything? Say DONE when it is ready!', car, done: false };
    },
  };
}

let be = null;
export async function initCloud() {
  try {
    if (new URLSearchParams(location.search).has('mockcloud')) be = mockBackend();
    else if (SUPABASE_URL && SUPABASE_KEY) {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
      be = supabaseBackend(createClient(SUPABASE_URL, SUPABASE_KEY));
    }
    if (be) { await be.init(); cloud.enabled = true; await cloud.refreshRole(); }
  } catch (e) { console.warn('login service unavailable', e); be = null; cloud.enabled = false; }
  return cloud;
}
for (const k of ['signIn', 'signUp', 'signOut', 'reset', 'setPassword', 'list', 'put', 'del', 'getPack', 'setPack', 'members', 'addMember', 'removeMember', 'aiChat']) cloud[k] = (...a) => be[k](...a);
// look up this account's family role (null when logged out or not added by the owner)
cloud.refreshRole = async () => {
  cloud.role = null;
  if (be && cloud.user) { try { cloud.role = await be.role(); } catch (e) { console.warn('could not read family role', e); } }
  return cloud.role;
};
Object.defineProperty(cloud, 'member', { get: () => !!(cloud.user && cloud.role) });
