// Backend config.
//
// Dono khaali hain to app DEMO mode me chalta hai: accounts aur notes isi
// browser ke localStorage me rehte hain (doston ko nahi dikhenge).
//
// Asli backend chalu karne ke liye README ka "Live backend" section dekho,
// phir yahan apne Supabase project ki URL aur anon (public) key daalo.
// anon key public hone ke liye bani hai — database ko Row Level Security
// policies bachati hain, jo supabase/schema.sql me hain.

export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
