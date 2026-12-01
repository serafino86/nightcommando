"use strict";
// The NGC Hub runs in a sandboxed Google iframe: third-party storage there is wiped or partitioned by
// many browsers (so players were logged out after switching app), and downloads are often blocked.
// This first-party page keeps the session token and shows the finished poster full screen.
(() => {
  const allowed = window.ngcPosterOrigins || /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/;
  const frame = document.querySelector("iframe");
  // Only the Hub inside our own iframe may talk to us: right origin and a window nested in that frame.
  const fromHub = (event) => {
    if (!allowed.test(event.origin) || !frame) return false;
    let current = event.source;
    for (let depth = 0; current && depth < 6; depth += 1) {
      if (current === frame.contentWindow) return true;
      if (current === current.parent) return false;
      current = current.parent;
    }
    return false;
  };
  const tokenKey = (role) => `ngcSession:${role === "r4" ? "r4" : "player"}`;
  // The Hub's language choice lives here too (first-party storage survives where the iframe's does not).
  const LANGS = ["it", "fr", "en", "de", "ru", "tr"];
  const TEXTS = {
    it: ["Salva nella galleria", "Chiudi", "Poster della formazione: tieni premuto per salvarlo", "Non si apre?", "Apri l’Hub direttamente"],
    fr: ["Enregistrer dans la galerie", "Fermer", "Affiche de la formation : appuie longuement pour l’enregistrer", "Ça ne s’ouvre pas ?", "Ouvrir le Hub directement"],
    en: ["Save to gallery", "Close", "Lineup poster: press and hold to save it", "Not opening?", "Open the Hub directly"],
    de: ["In Galerie speichern", "Schließen", "Aufstellungsposter: lange drücken zum Speichern", "Öffnet sich nicht?", "Hub direkt öffnen"],
    ru: ["Сохранить в галерею", "Закрыть", "Постер состава: нажми и удерживай, чтобы сохранить", "Не открывается?", "Открыть Хаб напрямую"],
    // Turkish is for players only: the poster bar (R4) stays in English, the fallback link is translated.
    tr: ["Save to gallery", "Close", "Lineup poster: press and hold to save it", "Açılmıyor mu?", "Hub'ı doğrudan aç"]
  };
  const savedLang = () => {
    try {
      const value = localStorage.getItem("ngcLang");
      if (LANGS.includes(value)) return value;
    } catch { /* storage blocked */ }
    return null;
  };
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || (data.type !== "ngc-lang-get" && data.type !== "ngc-lang-set") || !fromHub(event)) return;
    if (data.type === "ngc-lang-get") {
      const lang = savedLang();
      if (lang) event.source.postMessage({ type: "ngc-lang", lang }, event.origin);
    } else if (LANGS.includes(data.lang)) {
      try { localStorage.setItem("ngcLang", data.lang); } catch { /* storage blocked */ }
      translate(data.lang);
    }
  });
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || (data.type !== "ngc-token-get" && data.type !== "ngc-token-set") || !fromHub(event)) return;
    const key = tokenKey(data.role);
    try {
      if (data.type === "ngc-token-get") {
        event.source.postMessage({ type: "ngc-token", role: data.role === "r4" ? "r4" : "player", token: localStorage.getItem(key) }, event.origin);
      } else if (typeof data.token === "string" && /^[a-f0-9]{64}$/.test(data.token)) {
        localStorage.setItem(key, data.token);
      } else if (data.token === null) {
        localStorage.removeItem(key);
      }
    } catch {
      if (data.type === "ngc-token-get") event.source.postMessage({ type: "ngc-token", role: data.role, token: null }, event.origin);
    }
  });
  const style = document.createElement("style");
  style.textContent = `
.ngc-poster{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;background:#05060a}
.ngc-poster[hidden]{display:none}
.ngc-poster-bar{flex:0 0 auto;display:flex;justify-content:center;gap:8px;padding:6px 8px}
.ngc-poster-bar button{min-height:34px;padding:4px 14px;border-radius:8px;border:1px solid #353a4b;background:#202534;color:#f7f7fa;font:700 13px system-ui,sans-serif}
.ngc-poster-bar .primary{background:#b4fae4;color:#082b20;border-color:#b4fae4}
.ngc-poster img{flex:1 1 auto;min-height:0;width:100%;object-fit:contain;display:block;-webkit-touch-callout:default}`;
  document.head.append(style);
  const overlay = document.createElement("div");
  overlay.className = "ngc-poster";
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Poster NGC");
  const bar = document.createElement("div");
  bar.className = "ngc-poster-bar";
  const save = document.createElement("button");
  save.type = "button";
  save.className = "primary";
  save.textContent = "Salva nella galleria";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Chiudi";
  const picture = document.createElement("img");
  picture.alt = "Poster della formazione: tieni premuto per salvarlo";
  bar.append(save, close);
  function translate(lang) {
    const [saveText, closeText, altText, failText, linkText] = TEXTS[lang] || TEXTS.en;
    document.documentElement.lang = lang;
    save.textContent = saveText;
    close.textContent = closeText;
    picture.alt = altText;
    const fallback = document.querySelector(".fallback");
    const link = fallback?.querySelector("a");
    if (link) {
      link.textContent = linkText;
      fallback.firstChild.nodeValue = `${failText} `;
    }
  }
  translate(savedLang() || (LANGS.includes(navigator.language?.slice(0, 2)) ? navigator.language.slice(0, 2) : "en"));
  overlay.append(bar, picture);
  document.body.append(overlay);
  let current = null;

  function hide() {
    overlay.hidden = true;
    if (current) URL.revokeObjectURL(current.url);
    current = null;
    picture.removeAttribute("src");
  }
  close.addEventListener("click", hide);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && current) hide(); });
  save.addEventListener("click", () => {
    if (!current) return;
    const file = new File([current.blob], current.name, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: "NGC poster" }).catch(() => {});
      return;
    }
    const link = document.createElement("a");
    link.href = current.url;
    link.download = current.name;
    document.body.append(link);
    link.click();
    link.remove();
  });

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.type !== "ngc-poster" || !(data.image instanceof Blob) || !fromHub(event)) return;
    if (data.image.type !== "image/png" || data.image.size > 20 * 1024 * 1024) return;
    const name = typeof data.name === "string" && /^[\w.-]{1,80}\.png$/.test(data.name) ? data.name : "NGC-poster.png";
    hide();
    current = { blob: data.image, name, url: URL.createObjectURL(data.image) };
    picture.src = current.url;
    overlay.hidden = false;
    save.focus();
    if (event.source) event.source.postMessage({ type: "ngc-poster-ok" }, event.origin);
  });
})();
