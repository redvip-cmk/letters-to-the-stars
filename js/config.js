/* Letters to the Stars – config.js
   Leave both fields empty  -> PRIVATE sky: wishes are kept in this browser only (localStorage).
   Fill both fields         -> SHARED sky: every visitor sees every wish (Supabase, free tier).
   supabaseUrl:     the Project URL only, e.g. 'https://abcdefgh.supabase.co'
   supabaseAnonKey: the publishable key (sb_publishable_...) or the legacy anon key (eyJ...).
                    Never put the secret / service_role key here. */
window.LTS_CONFIG = {
  supabaseUrl: 'https://doqsqcnxelfvjhssaxhr.supabase.co',
  supabaseAnonKey: 'sb_publishable_OcheW07sbvlkRrBPYCZeCA_nCQ7xKdp',
  maxStars: 400,     // newest N wishes shown in the shared sky
  pollSeconds: 45,   // how often to look for wishes from other visitors
};
