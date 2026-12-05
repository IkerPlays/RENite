// Supabase project 1: auth, profile, owned skins and friends.
// Without keys (or without signing in) everything works as a local guest.
window.REN = window.REN || {};

REN.accounts = (() => {
  let client = null;
  let user = null;
  let profile = guestProfile();

  function guestProfile() {
    return { ...REN.store.data.guest, id: null, guest: true };
  }

  function check({ data, error }) {
    if (error) throw new Error(error.message);
    return data;
  }

  async function init() {
    const { url, anonKey } = REN.keys.accounts;
    if (!url || !anonKey) return publish();
    if (!window.supabase) throw new Error("Supabase library failed to load");
    client = window.supabase.createClient(url, anonKey, { auth: { storageKey: "renite.accounts" } });
    const { data } = await client.auth.getSession();
    user = data.session ? data.session.user : null;
    await refresh();
    client.auth.onAuthStateChange((event, session) => {
      const next = session ? session.user : null;
      if ((next && next.id) === (user && user.id)) return;
      user = next;
      // Deferred: Supabase advises against awaiting its client inside this callback.
      setTimeout(() => REN.ui.attempt(refresh), 0);
    });
  }

  function publish() {
    REN.bus.emit("profile", profile);
  }

  async function refresh() {
    if (!user) {
      profile = guestProfile();
      return publish();
    }
    const [row, wallet, owned] = await Promise.all([
      client.from("profiles").select("id, username, equipped_skin, xp").eq("id", user.id).single().then(check),
      client.from("wallets").select("coins").eq("user_id", user.id).single().then(check),
      client.from("user_skins").select("skin_id").eq("user_id", user.id).then(check)
    ]);
    profile = {
      id: row.id, username: row.username, xp: row.xp, equipped: row.equipped_skin,
      coins: wallet.coins, owned: owned.map(o => o.skin_id), guest: false
    };
    publish();
  }

  function requireAccount() {
    if (!client) throw new Error("Accounts are not configured yet");
    if (!user) throw new Error("Sign in to use this");
  }

  async function signIn(email, password) {
    if (!client) throw new Error("Accounts are not configured yet");
    user = check(await client.auth.signInWithPassword({ email, password })).user;
    await refresh();
  }

  // Returns false when the project requires the email to be confirmed first.
  async function signUp(email, password, username) {
    if (!client) throw new Error("Accounts are not configured yet");
    const data = check(await client.auth.signUp({ email, password, options: { data: { username } } }));
    if (!data.session) return false;
    user = data.user;
    await refresh();
    return true;
  }

  async function signOut() {
    if (client) await client.auth.signOut();
    user = null;
    await refresh();
  }

  async function equip(skinId) {
    if (user) {
      check(await client.rpc("equip_skin", { p_skin: skinId }));
      profile = { ...profile, equipped: skinId };
    } else {
      REN.store.data.guest.equipped = skinId;
      REN.store.save();
      profile = guestProfile();
    }
    publish();
  }

  // Online purchases are validated by the "buy-item" edge function, never by the client.
  async function buy(skinId, price) {
    if (profile.owned.includes(skinId)) throw new Error("You already own this skin");
    if (user) {
      const { data, error } = await client.functions.invoke("buy-item", { body: { skinId } });
      if (error) {
        const detail = error.context && await error.context.json().catch(() => null);
        throw new Error(detail && detail.error ? detail.error : "Purchase failed");
      }
      if (data && data.error) throw new Error(data.error);
      await refresh();
    } else {
      const guest = REN.store.data.guest;
      if (guest.coins < price) throw new Error("Not enough coins");
      guest.coins -= price;
      guest.owned = [...guest.owned, skinId];
      REN.store.save();
      profile = guestProfile();
      publish();
    }
  }

  function rename(name) {
    REN.store.data.guest.username = name;
    REN.store.save();
    if (!user) { profile = guestProfile(); publish(); }
  }

  // Saves a finished match. Signed in players are rewarded by the database, guests locally.
  async function recordMatch(result) {
    if (user) {
      const reward = check(await client.rpc("record_match", {
        p_placement: result.placement, p_teams: result.teams, p_kills: result.kills,
        p_damage: result.damage, p_seconds: result.seconds
      }));
      await refresh();
      return reward;
    }
    const reward = REN.rules.reward(result);
    const guest = REN.store.data.guest;
    guest.xp += reward.xp;
    guest.coins += reward.coins;
    guest.stats.matches++;
    guest.stats.kills += result.kills;
    if (result.placement === 1) guest.stats.wins++;
    REN.store.save();
    profile = guestProfile();
    publish();
    return reward;
  }

  async function friends() {
    requireAccount();
    return check(await client.rpc("list_friends"));
  }

  async function addFriend(username) {
    requireAccount();
    check(await client.rpc("send_friend_request", { p_username: username }));
  }

  async function answerRequest(otherId, accept) {
    requireAccount();
    check(await client.rpc("respond_friend_request", { p_from: otherId, p_accept: accept }));
  }

  async function removeFriend(otherId) {
    requireAccount();
    check(await client.rpc("remove_friend", { p_other: otherId }));
  }

  return {
    init, refresh, signIn, signUp, signOut, equip, buy, rename, recordMatch,
    friends, addFriend, answerRequest, removeFriend,
    get enabled() { return !!client; },
    get profile() { return profile; }
  };
})();
