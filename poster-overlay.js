"use strict";
// The NGC Hub runs in a sandboxed Google iframe where downloads and sharing are often blocked.
// It posts the finished poster here; this top page shows it full screen, ready to save or screenshot.
(() => {
  const allowed = window.ngcPosterOrigins || /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/;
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
    if (!allowed.test(event.origin)) return;
    const data = event.data;
    if (!data || data.type !== "ngc-poster" || !(data.image instanceof Blob)) return;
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
