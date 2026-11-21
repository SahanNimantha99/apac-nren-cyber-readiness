// Native disclosures remain usable before JavaScript loads on either renderer.
(() => {
  const preferences = ["light", "dark", "system"];
  const icons = {
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
    dark: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
    system: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  };
  const system = matchMedia("(prefers-color-scheme: dark)");
  let preference = "system";
  function paint() {
    document.documentElement.dataset.theme = preference === "dark" || (preference === "system" && system.matches) ? "dark" : "light";
    const button = document.querySelector(".nren-header #theme-toggle");
    if (!button) return;
    const next = preferences[(preferences.indexOf(preference) + 1) % preferences.length];
    button.querySelector("svg").innerHTML = icons[preference];
    button.title = preference[0].toUpperCase() + preference.slice(1) + " theme. Switch to " + next + " theme";
    button.setAttribute("aria-label", button.title);
  }
  function sync() {
    try { const saved = localStorage.getItem("theme"); preference = preferences.includes(saved) ? saved : "system"; } catch {}
    paint();
  }
  function scrollState() {
    document.querySelector(".nren-header")?.toggleAttribute("data-scrolled", scrollY > 8);
  }
  document.addEventListener("click", event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(".nren-header #theme-toggle")) {
      preference = preferences[(preferences.indexOf(preference) + 1) % preferences.length];
      try { localStorage.setItem("theme", preference); } catch {}
      paint();
    }
    for (const details of document.querySelectorAll(".nren-header details[open]")) {
      if (!details.contains(target)) details.open = false;
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const details = document.querySelector(".nren-header details[open]");
    if (details) { details.open = false; details.querySelector("summary").focus(); }
  });
  let verification = 0;
  async function verifyAccount() {
    const header = document.querySelector(".nren-header");
    if (!header) return;
    const generation = ++verification;
    try {
      const response = await fetch("/api/public-account", {cache:"no-store"});
      if (!response.ok) return;
      const account = await response.json();
      if (generation !== verification || !header.isConnected) return;
      const portal = header.querySelector(".nh-portal");
      if (Boolean(account) !== Boolean(portal) || (account && (
        account.name !== header.querySelector(".nh-fullname")?.textContent ||
        account.label !== portal.textContent || account.href !== portal.getAttribute("href")
      ))) { location.reload(); return; }
      header.removeAttribute("data-revalidating");
    } catch { /* Retain the current page during a network interruption. */ }
  }
  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel("nren-session-change");
    channel.addEventListener("message", verifyAccount);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") verifyAccount();
  });
  system.addEventListener("change", paint);
  window.addEventListener("storage", sync);
  window.addEventListener("scroll", scrollState, {passive:true});
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      document.querySelector(".nren-header")?.setAttribute("data-revalidating", "");
      verifyAccount();
    }
    sync(); scrollState();
  });
  document.addEventListener("DOMContentLoaded", () => { sync(); scrollState(); });
  document.addEventListener("nren-header-mounted", () => { sync(); scrollState(); });
  sync(); scrollState();
})();
