// LIVE STORE — Supabase (Postgres + Auth + Storage).
//
// Jo bhi security matter karti hai wo database me hai (supabase/schema.sql):
// Row Level Security policies, ownership checks, ek user ek hi note ko ek
// baar rate kar sakta hai. Yahan sirf client side ka kaam hai.

import { avgOf, extOf } from './helpers.js';

const FRIENDLY = [
  [/invalid login credentials/i, 'Email ya password galat hai.'],
  [/email not confirmed/i, 'Pehle email confirm karo — inbox me link aaya hoga.'],
  [/user already registered/i, 'Ye email pehle se registered hai. Login karo.'],
  [/password should be at least/i, 'Password chhota hai — kam se kam 6 characters.'],
  [/rate limit|too many/i, 'Thodi der me try karo (bahut zyada attempts ho gaye).'],
  [/duplicate key.*ratings|ratings_pkey/i, 'Tumne is note ko pehle hi rate kiya hai.'],
  [/Apni hi note/i, 'Apni hi note ko rate nahi kar sakte.'],
  [/row-level security|new row violates/i, 'Ye kaam allowed nahi hai (RLS ne roka). Login karke try karo.'],
  [/Failed to fetch|NetworkError/i, 'Network problem — internet check karo.']
];

function friendly(err) {
  const raw = (err && (err.message || err.error_description || err.hint)) || String(err || 'Kuch galat ho gaya.');
  for (const [re, msg] of FRIENDLY) if (re.test(raw)) return new Error(msg);
  return new Error(raw);
}

export async function createSupabaseStore(url, key) {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const listeners = [];
  const mapUser = (u) =>
    u
      ? {
          id: u.id,
          name: (u.user_metadata && u.user_metadata.display_name) || (u.email || '').split('@')[0] || 'Student',
          email: u.email || ''
        }
      : null;

  let user = null;
  const { data: sessionData } = await sb.auth.getSession();
  user = mapUser(sessionData && sessionData.session ? sessionData.session.user : null);

  sb.auth.onAuthStateChange((_event, session) => {
    user = mapUser(session ? session.user : null);
    listeners.forEach((cb) => cb(user));
  });

  const mapNote = (row, myRating) => ({
    id: row.id,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    title: row.title,
    subject: row.subject,
    classLevel: row.class_level,
    kind: row.kind || 'notes',
    description: row.description || '',
    fileName: row.file_name,
    fileType: row.file_type,
    fileSize: Number(row.file_size) || 0,
    downloadCount: Number(row.download_count) || 0,
    ratingAvg: row.rating_avg != null ? Number(row.rating_avg) : avgOf(row.rating_sum, row.rating_count),
    ratingCount: Number(row.rating_count) || 0,
    myRating: Number(myRating) || 0,
    createdAt: row.created_at
  });

  async function attachMyRatings(rows) {
    if (!user || !rows.length) return rows.map((r) => mapNote(r, 0));
    const ids = rows.map((r) => r.id);
    const { data, error } = await sb.from('ratings').select('note_id,stars').eq('user_id', user.id).in('note_id', ids);
    if (error) return rows.map((r) => mapNote(r, 0));
    const mine = new Map((data || []).map((r) => [r.note_id, r.stars]));
    return rows.map((r) => mapNote(r, mine.get(r.id)));
  }

  // PostgREST filter syntax ke special characters hata do. Query khud
  // parameterised jaati hai — yahan sirf filter grammar saaf kar rahe hain.
  const cleanTerm = (q) =>
    String(q || '')
      .replace(/[,()%*\\'"`;:]/g, ' ')
      .trim()
      .slice(0, 80);

  return {
    mode: 'live',

    init() {},

    getUser: () => user,

    onChange(cb) { listeners.push(cb); },

    async signUp({ name, email, password }) {
      const display = String(name || '').trim().slice(0, 40);
      const { data, error } = await sb.auth.signUp({
        email: String(email || '').trim().toLowerCase(),
        password,
        options: { data: { display_name: display } }
      });
      if (error) throw friendly(error);
      return { needsConfirm: !(data && data.session) };
    },

    async signIn({ email, password }) {
      const { error } = await sb.auth.signInWithPassword({
        email: String(email || '').trim().toLowerCase(),
        password
      });
      if (error) throw friendly(error);
      return { needsConfirm: false };
    },

    async signOut() {
      const { error } = await sb.auth.signOut();
      if (error) throw friendly(error);
    },

    async listNotes({ q = '', classLevel = '', sort = 'new', kind = '' } = {}) {
      let query = sb.from('notes').select('*');
      const term = cleanTerm(q);
      if (term) {
        query = query.or(
          `title.ilike.%${term}%,subject.ilike.%${term}%,description.ilike.%${term}%,owner_name.ilike.%${term}%`
        );
      }
      if (kind) query = query.eq('kind', kind);
      if (classLevel) query = query.eq('class_level', classLevel);
      if (sort === 'top') query = query.order('rating_avg', { ascending: false }).order('rating_count', { ascending: false });
      else if (sort === 'downloads') query = query.order('download_count', { ascending: false });
      else query = query.order('created_at', { ascending: false });
      const { data, error } = await query.limit(120);
      if (error) throw friendly(error);
      return attachMyRatings(data || []);
    },

    async getNote(id) {
      const { data, error } = await sb.from('notes').select('*').eq('id', id).maybeSingle();
      if (error) throw friendly(error);
      if (!data) return null;
      const [shaped] = await attachMyRatings([data]);
      return shaped;
    },

    async isAdmin() {
      if (!user) return false;
      const { data, error } = await sb.rpc('is_admin');
      if (error) return false;
      return Boolean(data);
    },

    async myNotes() {
      if (!user) return [];
      const { data, error } = await sb
        .from('notes')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw friendly(error);
      return attachMyRatings(data || []);
    },

    async uploadNote({ title, subject, classLevel, kind, description, file }) {
      if (!user) throw new Error('Pehle login karo.');
      if (!file) throw new Error('Koi file choose karo.');
      const path = `${user.id}/${crypto.randomUUID()}.${extOf(file.name, file.type)}`;
      const { error: upErr } = await sb.storage
        .from('notes')
        .upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
      if (upErr) throw friendly(upErr);

      const { data, error } = await sb
        .from('notes')
        .insert({
          owner_id: user.id,
          owner_name: user.name,
          title: title.trim().slice(0, 120),
          subject: subject.trim().slice(0, 40),
          class_level: classLevel,
          kind: kind || 'notes',
          description: (description || '').trim().slice(0, 600) || null,
          file_path: path,
          file_name: file.name.slice(0, 120),
          file_type: file.type || 'application/octet-stream',
          file_size: file.size
        })
        .select()
        .single();
      if (error) {
        await sb.storage.from('notes').remove([path]);
        throw friendly(error);
      }
      return mapNote(data, 0);
    },

    async deleteNote(id) {
      if (!user) throw new Error('Pehle login karo.');
      const { data, error } = await sb.from('notes').select('file_path').eq('id', id).maybeSingle();
      if (error) throw friendly(error);
      const { error: delErr } = await sb.from('notes').delete().eq('id', id);
      if (delErr) throw friendly(delErr);
      if (data && data.file_path) await sb.storage.from('notes').remove([data.file_path]);
    },

    async rate(id, stars) {
      if (!user) throw new Error('Rating dene ke liye login karo.');
      const { error } = await sb
        .from('ratings')
        .upsert({ note_id: id, user_id: user.id, stars: Math.max(1, Math.min(5, Number(stars))) }, {
          onConflict: 'note_id,user_id'
        });
      if (error) throw friendly(error);
      return this.getNote(id);
    },

    async previewUrl(id) {
      const { data, error } = await sb.from('notes').select('file_path').eq('id', id).maybeSingle();
      if (error) throw friendly(error);
      if (!data) throw new Error('Note nahi mili.');
      const { data: pub } = sb.storage.from('notes').getPublicUrl(data.file_path);
      return pub.publicUrl;
    },

    async download(id) {
      const { data, error } = await sb.from('notes').select('file_path,file_name').eq('id', id).maybeSingle();
      if (error) throw friendly(error);
      if (!data) throw new Error('Note nahi mili.');
      const { data: pub } = sb.storage.from('notes').getPublicUrl(data.file_path);
      try {
        const res = await fetch(pub.publicUrl);
        if (!res.ok) throw new Error('download fail');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = data.file_name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      } catch (err) {
        window.open(pub.publicUrl, '_blank', 'noopener');
      }
      await sb.rpc('increment_download', { p_note_id: id });
    }
  };
}
