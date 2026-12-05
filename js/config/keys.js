// Backend keys. Leave a block empty to run that part in offline mode.
// Only public keys go here (Supabase anon/publishable key, Firebase web config).
// Never paste a Supabase service_role / secret key in this file.
window.REN = window.REN || {};

REN.keys = {
  // Supabase project 1: auth, profiles, skins, friends
  accounts: { url: "", anonKey: "" },

  // Supabase project 2: daily shop, news, matches, realtime positions
  live: { url: "", anonKey: "" },

  // Firebase: LiveOps, party lobby, text chat, voice signaling
  firebase: { apiKey: "", authDomain: "", databaseURL: "", projectId: "", appId: "" }
};
