/* Letters to the Stars – config.js
   Leave both fields empty  -> PRIVATE sky: letters are kept in this browser only (localStorage).
   Fill both fields         -> SHARED sky: every visitor sees every letter (Supabase, free tier).
   Setup steps: see README.md and supabase.sql. The anon key is meant to be public; Row Level
   Security in supabase.sql only lets visitors READ visible letters and ADD new ones. */
window.LTS_CONFIG = {
  supabaseUrl: 'https://doqsqcnxelfvjhssaxhr.supabase.co/rest/v1/',        // e.g. 'https://abcdefgh.supabase.co'
  supabaseAnonKey: 'sb_publishable_OcheW07sbvlkRrBPYCZeCA_nCQ7xKdp',    // Project Settings -> API -> anon public key
  maxStars: 400,          // newest N stars shown in the shared sky
  pollSeconds: 45,        // how often to look for letters from other visitors
};
