// DEMO STORE — koi server nahi.
//
// Sab kuch isi browser ke localStorage me rehta hai. Passwords bhi hash
// hokar save hote hain, par ye asli security nahi hai: data user ke apne
// browser me hai. Doosre phone se login nahi hoga aur doosre ki notes
// nahi dikhengi. Ye sirf tab tak hai jab tak asli backend (Supabase)
// connect nahi hota — README dekho.

import { pdfDataUrl, SEED_NOTES } from './demo-seed.js';
import { MAX_FILE_BYTES, avgOf } from './helpers.js';

const KEY = 'nb.demo.v1';
const DEMO_FILE_CAP = 1.5 * 1024 * 1024;
const enc = new TextEncoder();

const uid = () => 'u_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const noteId = () => 'n_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

async function derive(password, saltHex) {
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map((h) => parseInt(h, 16)));
  if (globalThis.crypto?.subtle) {
    const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
      material,
      256
    );
    return hex(bits);
  }
  // Purane/insecure browsers ke liye fallback (sirf demo mode).
  let h = 2166136261;
  const s = saltHex + password;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ('00000000' + (h >>> 0).toString(16)).slice(-8).repeat(8);
}

function randomSalt() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return hex(bytes.buffer);
}

function seed() {
  const notes = SEED_NOTES.map((s) => {
    const ratings = {};
    s.seedRatings.forEach((stars, i) => { ratings['seed-r' + i] = stars; });
    const file = `demo-${s.subject.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
    return {
      id: noteId(),
      ownerId: s.ownerId,
      ownerName: s.ownerName,
      title: s.title,
      subject: s.subject,
      classLevel: s.classLevel,
      kind: s.kind || 'notes',
      description: s.description,
      fileName: file,
      fileType: 'application/pdf',
      fileSize: 1200,
      dataUrl: pdfDataUrl(s.lines),
      downloadCount: 12 + Math.floor(Math.random() * 90),
      ratings,
      createdAt: new Date(Date.now() - s.daysAgo * 86400000).toISOString()
    };
  });
  return { users: [], notes, session: null };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.notes)) return parsed;
    }
  } catch (err) {
    console.warn('demo state padha nahi ja saka', err);
  }
  const fresh = seed();
  try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch (err) { console.warn(err); }
  return fresh;
}

function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    const e = new Error('Demo mode ki jagah bhar gayi. Purani notes delete karo, ya backend connect karo (README).');
    e.code = 'quota';
    throw e;
  }
}

const shape = (n, meId) => ({
  id: n.id,
  ownerId: n.ownerId,
  ownerName: n.ownerName,
  title: n.title,
  subject: n.subject,
  classLevel: n.classLevel,
  kind: n.kind || 'notes',
  description: n.description || '',
  fileName: n.fileName,
  fileType: n.fileType,
  fileSize: n.fileSize,
  downloadCount: n.downloadCount || 0,
  ratingAvg: avgOf(sumOf(n), Object.keys(n.ratings || {}).length),
  ratingCount: Object.keys(n.ratings || {}).length,
  myRating: meId && n.ratings ? n.ratings[meId] || 0 : 0,
  createdAt: n.createdAt
});

const sumOf = (n) => Object.values(n.ratings || {}).reduce((a, b) => a + b, 0);

export async function createDemoStore({ seedSamples = true } = {}) {
  let state = load();
  if (!seedSamples && state.users.length === 0 && state.notes.every((n) => String(n.ownerId).startsWith('seed-user'))) {
    // Bundled official material hai, to sample notes ki zarurat nahi.
    state = { users: [], notes: [], session: state.session };
    save(state);
  }
  const listeners = [];

  const emit = () => listeners.forEach((cb) => cb(currentUser()));

  function currentUser() {
    if (!state.session) return null;
    const u = state.users.find((x) => x.id === state.session);
    return u ? { id: u.id, name: u.name, email: u.email } : null;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  return {
    mode: 'demo',

    init() {},

    getUser: currentUser,

    onChange(cb) { listeners.push(cb); },

    async signUp({ name, email, password }) {
      await sleep(150);
      const mail = String(email || '').trim().toLowerCase();
      if (!name || name.trim().length < 2) throw new Error('Naam kam se kam 2 letters ka hona chahiye.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) throw new Error('Email theek nahi lag raha.');
      if (String(password || '').length < 6) throw new Error('Password kam se kam 6 characters ka rakho.');
      if (state.users.some((u) => u.email === mail)) throw new Error('Ye email pehle se registered hai. Login karo.');

      const salt = randomSalt();
      const user = {
        id: uid(),
        name: name.trim().slice(0, 40),
        email: mail,
        salt,
        hash: await derive(password, salt),
        createdAt: new Date().toISOString()
      };
      state.users.push(user);
      state.session = user.id;
      save(state);
      emit();
    },

    async signIn({ email, password }) {
      await sleep(150);
      const mail = String(email || '').trim().toLowerCase();
      const user = state.users.find((u) => u.email === mail);
      if (!user) throw new Error('Is email se koi account nahi mila. Pehle sign up karo.');
      const hash = await derive(password, user.salt);
      if (hash !== user.hash) throw new Error('Password galat hai.');
      state.session = user.id;
      save(state);
      emit();
    },

    async signOut() {
      state.session = null;
      save(state);
      emit();
    },

    async listNotes({ q = '', classLevel = '', sort = 'new', kind = '' } = {}) {
      await sleep(60);
      const me = state.session;
      const term = q.trim().toLowerCase();
      let rows = state.notes.filter((n) => {
        if (kind && (n.kind || 'notes') !== kind) return false;
        if (classLevel && n.classLevel !== classLevel) return false;
        if (!term) return true;
        return [n.title, n.subject, n.description, n.ownerName]
          .join(' ')
          .toLowerCase()
          .includes(term);
      });
      rows = rows.map((n) => shape(n, me));
      if (sort === 'top') rows.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount);
      else if (sort === 'downloads') rows.sort((a, b) => b.downloadCount - a.downloadCount);
      else rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return rows;
    },

    async getNote(id) {
      await sleep(40);
      const n = state.notes.find((x) => x.id === id);
      return n ? shape(n, state.session) : null;
    },

    // Demo mode me admin nahi hota: admin rights sirf server side milte hain.
    async isAdmin() {
      return false;
    },

    async myNotes() {
      await sleep(40);
      return state.notes
        .filter((n) => n.ownerId === state.session)
        .map((n) => shape(n, state.session))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },

    async uploadNote({ title, subject, classLevel, kind, description, file }) {
      if (!state.session) throw new Error('Pehle login karo.');
      const user = currentUser();
      if (!file) throw new Error('Koi file choose karo.');
      if (file.size > DEMO_FILE_CAP) {
        throw new Error('Demo mode me file 1.5 MB tak hi chalti hai. Backend connect hone par 20 MB tak jayegi.');
      }
      if (file.size > MAX_FILE_BYTES) throw new Error('File 20 MB se badi hai.');
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('File padhi nahi ja saki.'));
        reader.readAsDataURL(file);
      });
      const note = {
        id: noteId(),
        ownerId: user.id,
        ownerName: user.name,
        title: title.trim().slice(0, 120),
        subject: subject.trim().slice(0, 40),
        classLevel,
        kind: kind || 'notes',
        description: (description || '').trim().slice(0, 600),
        fileName: file.name.slice(0, 120),
        fileType: file.type || 'application/octet-stream',
        fileSize: file.size,
        dataUrl,
        downloadCount: 0,
        ratings: {},
        createdAt: new Date().toISOString()
      };
      state.notes.push(note);
      save(state);
      return shape(note, state.session);
    },

    async deleteNote(id) {
      const n = state.notes.find((x) => x.id === id);
      if (!n) throw new Error('Note nahi mili.');
      if (n.ownerId !== state.session) throw new Error('Sirf apni note delete kar sakte ho.');
      state.notes = state.notes.filter((x) => x.id !== id);
      save(state);
    },

    async rate(id, stars) {
      if (!state.session) throw new Error('Rating dene ke liye login karo.');
      const n = state.notes.find((x) => x.id === id);
      if (!n) throw new Error('Note nahi mili.');
      if (n.ownerId === state.session) throw new Error('Apni hi note ko rate nahi kar sakte.');
      n.ratings = n.ratings || {};
      n.ratings[state.session] = Math.max(1, Math.min(5, Number(stars)));
      save(state);
      return shape(n, state.session);
    },

    async previewUrl(id) {
      const n = state.notes.find((x) => x.id === id);
      if (!n) throw new Error('Note nahi mili.');
      const res = await fetch(n.dataUrl);
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },

    async download(id) {
      const n = state.notes.find((x) => x.id === id);
      if (!n) throw new Error('Note nahi mili.');
      const res = await fetch(n.dataUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = n.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      n.downloadCount = (n.downloadCount || 0) + 1;
      save(state);
    },

    async resetDemo() {
      state = seed();
      save(state);
      emit();
    }
  };
}
