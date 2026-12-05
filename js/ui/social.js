// Friends list, party text chat and voice controls.
window.REN = window.REN || {};

REN.socialUI = (() => {
  const { $, el, button, attempt, toast } = REN.ui;
  let unread = 0;

  async function loadFriends() {
    const profile = REN.accounts.profile;
    $("friends-locked").hidden = !profile.guest;
    $("friends-body").hidden = profile.guest;
    if (profile.guest) return;
    const list = await REN.accounts.friends();
    const rows = list.map(f => {
      const row = el("li");
      const img = el("img");
      img.src = `assets/img/skins/${REN.getSkin(f.equipped_skin).id}.png`;
      img.alt = "";
      const info = el("div");
      info.append(el("strong", "", f.username),
        el("small", "", f.status === "accepted" ? "Friend" : f.incoming ? "Wants to be your friend" : "Request sent"));
      const actions = el("div", "friend__actions");
      const act = (label, fn, style = "") => actions.append(button("btn btn--small " + style, label,
        () => attempt(async () => { await fn(); await loadFriends(); })));
      if (f.status === "pending" && f.incoming) {
        act("Accept", () => REN.accounts.answerRequest(f.friend_id, true), "btn--primary");
        act("Decline", () => REN.accounts.answerRequest(f.friend_id, false));
      } else {
        act(f.status === "accepted" ? "Remove" : "Cancel", () => REN.accounts.removeFriend(f.friend_id));
      }
      row.append(img, info, actions);
      return row;
    });
    $("friends-list").replaceChildren(...rows);
    $("friends-empty").hidden = rows.length > 0;
  }

  function addMessage(message) {
    const row = el("p");
    row.append(el("strong", "", message.name), document.createTextNode(" " + message.text));
    const log = $("chat-log");
    log.append(row);
    while (log.children.length > 40) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    if ($("chat").hidden) { unread++; renderBadge(); }
  }

  function renderBadge() {
    $("chat-badge").hidden = !unread;
    $("chat-badge").textContent = unread;
  }

  function renderVoice() {
    const { on, muted } = REN.voice;
    $("voice-btn").textContent = on ? "Leave voice" : "Join voice";
    $("mute-btn").hidden = !on;
    $("mute-btn").textContent = muted ? "Unmute" : "Mute";
    $("chat-btn").classList.toggle("is-live", on && !muted);
  }

  function init() {
    let lastRoom = null;
    $("chat-btn").addEventListener("click", () => {
      $("chat").hidden = !$("chat").hidden;
      unread = 0;
      renderBadge();
      if (!$("chat").hidden) $("chat-input").focus();
    });
    $("chat-form").addEventListener("submit", e => {
      e.preventDefault();
      const text = $("chat-input").value.trim();
      if (!text) return;
      attempt(async () => { await REN.realtime.sendChat(text); $("chat-input").value = ""; });
    });
    $("voice-btn").addEventListener("click", () => attempt(async () => {
      if (REN.voice.on) REN.voice.disable(); else await REN.voice.enable();
    }));
    $("mute-btn").addEventListener("click", REN.voice.toggleMute);
    $("friend-form").addEventListener("submit", e => {
      e.preventDefault();
      const name = $("friend-input").value.trim();
      if (!name) return;
      attempt(async () => {
        await REN.accounts.addFriend(name);
        $("friend-input").value = "";
        toast("Friend request sent");
        await loadFriends();
      });
    });
    REN.bus.on("room", room => {
      if (room.id === lastRoom) return;
      lastRoom = room.id;
      $("chat-log").replaceChildren();
      unread = 0;
      renderBadge();
    });
    REN.bus.on("chat", addMessage);
    REN.bus.on("voice", renderVoice);
    renderVoice();
  }

  return { init, loadFriends };
})();
