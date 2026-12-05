// Sign in / sign up window.
window.REN = window.REN || {};

REN.accountUI = (() => {
  const { $, attempt, openModal, closeModal, toast } = REN.ui;
  let creating = false;

  function render() {
    const profile = REN.accounts.profile;
    const configured = REN.accounts.enabled;
    $("account-signed").hidden = profile.guest;
    $("account-form").hidden = !profile.guest || !configured;
    $("account-offline").hidden = !profile.guest || configured;
    $("account-title").textContent = !profile.guest ? profile.username : creating ? "Create account" : "Sign in";
    $("username-row").hidden = !creating;
    $("auth-username").required = creating;
    $("auth-password").autocomplete = creating ? "new-password" : "current-password";
    $("auth-submit").textContent = creating ? "Create account" : "Sign in";
    $("auth-switch").textContent = creating ? "I already have an account" : "Create an account";
  }

  async function submit(e) {
    e.preventDefault();
    $("auth-submit").disabled = true;
    await attempt(async () => {
      const email = $("auth-email").value.trim();
      const password = $("auth-password").value;
      if (creating) {
        const ready = await REN.accounts.signUp(email, password, $("auth-username").value.trim());
        if (!ready) toast("Check your email to confirm the account");
      } else {
        await REN.accounts.signIn(email, password);
      }
      $("auth-password").value = "";
      closeModal("account-modal");
    });
    $("auth-submit").disabled = false;
  }

  function init() {
    $("profile-btn").addEventListener("click", () => { render(); openModal("account-modal"); });
    $("account-form").addEventListener("submit", submit);
    $("auth-switch").addEventListener("click", () => { creating = !creating; render(); });
    $("signout-btn").addEventListener("click", () => attempt(async () => {
      await REN.accounts.signOut();
      closeModal("account-modal");
    }));
    REN.bus.on("profile", render);
    render();
  }

  return { init };
})();
