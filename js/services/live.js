// Supabase project 2: daily item shop, news and in-match realtime data.
window.REN = window.REN || {};

REN.live = (() => {
  let client = null;

  async function init() {
    const { url, anonKey } = REN.keys.live;
    if (!url || !anonKey) return;
    if (!window.supabase) throw new Error("Supabase library failed to load");
    client = window.supabase.createClient(url, anonKey, { auth: { persistSession: false, storageKey: "renite.live" } });
    client.channel("news-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "news" }, () => REN.bus.emit("news"))
      .subscribe();
  }

  function nextMidnightUtc() {
    const d = new Date();
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  }

  // Offline rotation: same four items for everyone on a given UTC day.
  function localShop() {
    const day = Math.floor(Date.now() / 86400000);
    const pool = REN.game.skins.filter(s => !s.starter);
    const items = Array.from({ length: 4 }, (_, i) => pool[(day + i) % pool.length])
      .map((s, i) => ({ skinId: s.id, price: s.price, featured: i === 0 }));
    return { items, endsAt: nextMidnightUtc() };
  }

  async function shop() {
    if (!client) return localShop();
    const { data, error } = await client.rpc("get_today_shop");
    if (error) throw new Error("Shop: " + error.message);
    return {
      items: data.map(r => ({ skinId: r.skin_id, price: r.price, featured: r.featured })),
      endsAt: data.length ? Date.parse(data[0].ends_at) : nextMidnightUtc()
    };
  }

  async function news() {
    if (!client) return REN.game.defaultNews;
    const { data, error } = await client.from("news")
      .select("id, tag, title, body").order("published_at", { ascending: false }).limit(5);
    if (error) throw new Error("News: " + error.message);
    return data;
  }

  // Realtime channel used by the queue, parties and matches. Messages are broadcast, never stored.
  function channel(name, { key, meta, onMessage, onPeers, onError }) {
    if (!client) throw new Error("Live server is not configured");
    const ch = client.channel(name, { config: { presence: { key } } });
    let ready = false;
    ch.on("broadcast", { event: "msg" }, ({ payload }) => onMessage && onMessage(payload.type, payload.data))
      .on("presence", { event: "sync" }, () => {
        if (!onPeers) return;
        const state = ch.presenceState();
        onPeers(Object.keys(state).map(id => ({ ...state[id][0], id })));
      })
      .subscribe(status => {
        if (status === "SUBSCRIBED") { ready = true; if (meta) ch.track(meta); }
        else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !ready && onError) onError(status);
      });
    return {
      send(type, data) { if (ready) ch.send({ type: "broadcast", event: "msg", payload: { type, data } }); },
      leave() { ready = false; client.removeChannel(ch); }
    };
  }

  return { init, shop, news, channel, get enabled() { return !!client; } };
})();
