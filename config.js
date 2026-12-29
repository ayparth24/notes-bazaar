// Backend config.
//
// Yahan asli Supabase project ki URL aur anon (public) key hai. anon key
// public hone ke liye hi bani hai — database ko Row Level Security policies
// bachati hain, jo schema.sql me hain. Isliye ye repo me rakhna theek hai.
//
// Dono khaali kar do to app DEMO mode me chalta hai: accounts aur notes isi
// browser ke localStorage me rehte hain (doston ko nahi dikhenge).

export const SUPABASE_URL = 'https://myoxbtfyvbukhnfbgovg.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im15b3hidGZ5dmJ1a2huZmJnb3ZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MzIyNTUsImV4cCI6MjExNDEwODI1NX0.dIi4RyVjVIbb21eBzrZ5EN07TE_D-oSMXwUXTrM0NCQ';

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
