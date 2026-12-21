// Bracket Lab phone app: offline support + alerts sign-up (shown only in the installed app).
(() => {
  const KEY = "BCG81a1jAFeNgKymBzFMR3OUvO1CRatAxZ3a-vjbPC5NigZnb1EfGN6ne41jfiAolXMQJm58rzq4V-QU2Ya-zWU";
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {});
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const flag = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const setFlag = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  if (!standalone || !("PushManager" in window)) return;
  const want = location.hash === "#alerts";
  if (!want && (flag("bl-alerts-done") || flag("bl-alerts-later"))) return;
  const b64 = s => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const css = document.createElement("style");
  css.textContent = ".bl-al{position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:9999;background:var(--surface,#fff);color:var(--ink,#141920);border:1px solid var(--line,#dbe0e7);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.18);padding:14px 14px 12px;font:15px/1.4 var(--body,system-ui)}.bl-al b{display:block;margin-bottom:4px}.bl-al .row{display:flex;gap:8px;margin-top:10px}.bl-al button{flex:1;border:0;border-radius:10px;padding:10px;font:600 15px var(--body,system-ui);background:var(--raise,#eef1f5);color:inherit}.bl-al button.go{background:var(--accent,#cf5419);color:#fff}.bl-al textarea{width:100%;height:84px;margin-top:8px;font:12px var(--mono,monospace);border:1px solid var(--line,#dbe0e7);border-radius:8px;background:var(--raise,#eef1f5);color:inherit}";
  document.head.appendChild(css);
  const box = document.createElement("div"); box.className = "bl-al";
  const ask = () => { box.innerHTML = '<b>Get Bracket Lab alerts</b>Texas A&amp;M game days, results and new bracketology, once a day after the morning update.<div class="row"><button class="later">Not now</button><button class="go">Turn on</button></div>';
    box.querySelector(".later").onclick = () => { setFlag("bl-alerts-later", "1"); box.remove(); };
    box.querySelector(".go").onclick = turnOn; };
  const turnOn = async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { box.innerHTML = "<b>Alerts are off</b>To turn them on later: Settings &gt; Notifications &gt; Bracket Lab.<div class='row'><button class='later'>OK</button></div>"; box.querySelector(".later").onclick = () => { setFlag("bl-alerts-later", "1"); box.remove(); }; return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(KEY) });
      const code = JSON.stringify(sub);
      box.innerHTML = '<b>One last step</b>Copy this code and paste it to Claude in your Bracket Lab chat to finish setting up alerts.<textarea readonly></textarea><div class="row"><button class="later">Done</button><button class="go">Copy</button></div>';
      box.querySelector("textarea").value = code;
      box.querySelector(".go").onclick = async e => { try { await navigator.clipboard.writeText(code); e.target.textContent = "Copied"; } catch (_) { const t = box.querySelector("textarea"); t.focus(); t.select(); } };
      box.querySelector(".later").onclick = () => { setFlag("bl-alerts-done", "1"); box.remove(); };
    } catch (err) { box.innerHTML = "<b>Couldn't turn on alerts</b>" + String(err && err.message || err).replace(/</g, "&lt;") + "<div class='row'><button class='later'>Close</button></div>"; box.querySelector(".later").onclick = () => box.remove(); }
  };
  const show = () => { ask(); document.body.appendChild(box); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(show, 1200)); else setTimeout(show, 1200);
})();
