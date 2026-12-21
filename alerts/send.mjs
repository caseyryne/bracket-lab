// Builds today's Bracket Lab alert from docs/data.json and sends it by web push.
// Usage: node alerts/send.mjs [--dry]   Env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SUBSCRIPTIONS (JSON object or array)
import fs from "node:fs";
const dry = process.argv.includes("--dry");
const D = JSON.parse(fs.readFileSync("docs/data.json", "utf8"));
const cfg = JSON.parse(fs.readFileSync("alerts/config.json", "utf8"));
const stPath = "alerts/state.json";
const st = JSON.parse(fs.readFileSync(stPath, "utf8"));
const today = process.env.BL_TODAY || new Intl.DateTimeFormat("en-CA", { timeZone: cfg.tz }).format(new Date());
const upd = D.meta.updated;
const out = m => { console.log(m); };
if (upd !== today) { out(`data.json is from ${upd}, not today (${today}); no alert`); process.exit(0); }
if (st.last_update === upd && !process.argv.includes("--force")) { out(`already handled update ${upd}`); process.exit(0); }

const T = Object.fromEntries(D.ratings.map(r => [r.id, r]));
const S = D.schedule, d0 = new Date(S.d0 + "T12:00:00Z");
const dateOf = k => new Date(d0.getTime() + S.d[k] * 864e5).toISOString().slice(0, 10);
const nm = id => (T[id] && (T[id].sh || T[id].name)) || "TBD";
const pct = p => Math.min(99, Math.max(1, Math.round(p * 100))) + "%";
const since = st.last_update || new Date(Date.parse(today + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
const bt = D.bracketology || {};
const fmtD = s => new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const msgs = [];
const newState = { last_update: upd, bracketology_date: bt.date || st.bracketology_date || null, seeds: { ...(st.seeds || {}) } };

for (const id of cfg.teams) {
  const me = T[id]; if (!me) continue;
  const lines = [];
  // results since the last alert
  for (let k = 0; k < S.h.length; k++) {
    if (!S.done[k] || (S.h[k] !== id && S.a[k] !== id)) continue;
    const dt = dateOf(k); if (dt < since || dt >= today) continue;
    const home = S.h[k] === id, us = home ? S.hs[k] : S.as[k], them = home ? S.as[k] : S.hs[k], opp = nm(home ? S.a[k] : S.h[k]);
    let pre = "";
    if (D.tracker && D.tracker.id) { // model's pregame chance, if it was logged
      const tr = D.tracker; for (let j = 0; j < tr.id.length; j++) if (tr.h[j] === S.h[k] && tr.a[j] === S.a[k] && tr.d[j] === dt) { const ph = tr.p[j]; if (ph != null) pre = ` (model had ${pct(home ? ph : 1 - ph)})`; }
    }
    lines.push(`${us > them ? "Beat" : "Lost to"} ${opp} ${us}–${them}${S.ot && S.ot[k] ? " (OT)" : ""}${pre}.`);
  }
  // today's game
  for (let k = 0; k < S.h.length; k++) {
    if (S.done[k] || (S.h[k] !== id && S.a[k] !== id) || dateOf(k) !== today) continue;
    const home = S.h[k] === id, p = S.p[k] == null ? null : (home ? S.p[k] : 1 - S.p[k]);
    lines.push(`Today: ${S.n[k] ? "vs" : home ? "vs" : "at"} ${nm(home ? S.a[k] : S.h[k])}${p == null ? "" : `, ${pct(p)} to win`}.`);
  }
  // new bracketology
  if (st.bracketology_date && bt.date && bt.date !== st.bracketology_date && Array.isArray(bt.field)) {
    const f = bt.field.find(x => x.id === id), prev = (st.seeds || {})[id];
    const where = f ? `${f.seed} seed, ${f.region}${f.opening ? " (First Four)" : ""}` : "not in the field";
    lines.push(`New bracketology (${String(bt.source || "").replace(/\s*\(.*\)/, "")}, ${fmtD(bt.date)}): ${where}${prev && prev !== where ? ` (was ${prev})` : ""}.`);
    newState.seeds[id] = where;
  } else if (Array.isArray(bt.field) && !newState.seeds[id]) {
    const f = bt.field.find(x => x.id === id); newState.seeds[id] = f ? `${f.seed} seed, ${f.region}${f.opening ? " (First Four)" : ""}` : "not in the field";
  }
  if (!lines.length) continue;
  const mv = me.prev_rank && me.prev_rank !== me.rank ? ` (${me.prev_rank > me.rank ? "up" : "down"} from #${me.prev_rank})` : "";
  lines.push(`Now #${me.rank}${mv}, ${me.w}–${me.l}.`);
  msgs.push({ title: me.name, body: lines.join(" "), tag: "team-" + id, url: cfg.url });
}

if (!msgs.length) out("nothing new for followed teams today");
for (const m of msgs) out(`ALERT: ${m.title}: ${m.body}`);
if (!dry && msgs.length) {
  let subs = JSON.parse(process.env.PUSH_SUBSCRIPTIONS || "[]"); if (!Array.isArray(subs)) subs = [subs];
  if (!subs.length) { out("no subscriptions set (PUSH_SUBSCRIPTIONS secret is empty)"); }
  const webpush = (await import("web-push")).default;
  if (subs.length) webpush.setVapidDetails(cfg.url, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  let ok = 0;
  for (const s of subs) for (const m of msgs) {
    try { await webpush.sendNotification(s, JSON.stringify(m), { TTL: 6 * 3600, urgency: "normal" }); ok++; }
    catch (e) { console.error("push failed:", e.statusCode, e.body || e.message); if (e.statusCode === 404 || e.statusCode === 410) console.error("subscription expired: turn alerts on again in the app"); process.exitCode = 1; }
  }
  out(`sent ${ok} notification(s)`);
}
if (!dry) fs.writeFileSync(stPath, JSON.stringify(newState, null, 1) + "\n");
