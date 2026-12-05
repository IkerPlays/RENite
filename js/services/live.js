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

  // Realtime channel for a match. Positions are broadcast and never written to the database.
  // Ready for the gameplay update: const match = REN.live.joinMatch(id, me, onMove, onPlayers)
  function joinMatch(matchId, me, onMove, onPlayers) {
    if (!client) throw new Error("Live server is not configured");
    const channel = client.channel("match:" + matchId, { config: { presence: { key: me.id } } });
    channel
      .on("broadcast", { event: "move" }, ({ payload }) => onMove(payload))
      .on("presence", { event: "sync" }, () => onPlayers(Object.keys(channel.presenceState())))
      .subscribe(status => { if (status === "SUBSCRIBED") channel.track({ username: me.username, skin: me.skin }); });

    let lastSent = 0;
    return {
      sendPosition(x, y, z, rotation) {
        const now = performance.now();
        if (now - lastSent < 66) return; // about 15 updates per second
        lastSent = now;
        channel.send({ type: "broadcast", event: "move", payload: { id: me.id, x, y, z, rotation } });
      },
      leave() { client.removeChannel(channel); }
    };
  }

  return { init, shop, news, joinMatch, get enabled() { return !!client; } };
})();
