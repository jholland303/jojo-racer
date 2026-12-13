// Optional family login (Supabase) to keep cars across computers and visits.
// One login on the big-screen computer saves the whole garage for that account.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const BUCKET = 'cars';
const listeners = [];
export const cloud = { enabled: false, user: null, onAuth: (f) => listeners.push(f) };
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
    if (be) { await be.init(); cloud.enabled = true; }
  } catch (e) { console.warn('login service unavailable', e); be = null; cloud.enabled = false; }
  return cloud;
}
for (const k of ['signIn', 'signUp', 'signOut', 'reset', 'setPassword', 'list', 'put', 'del']) cloud[k] = (...a) => be[k](...a);
