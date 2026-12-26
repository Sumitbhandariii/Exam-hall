/* Exam's Target part 13: live quiz through the Cloudflare live server (WebSocket), answers grouped by option */
const feedHTML = s => `<h2 class="ph">Who chose what</h2>${[0, 1, 2, 3].map(k => {
  const r = s.feed.filter(f => f.choice === k), tot = s.counts ? s.counts[k].cnt : r.length;
  return `<div class="fg ${k === s.correct ? "ok" : ""}"><div class="fgh"><b>${L[k]}</b><span class="mute">${tot} chose this</span></div><div class="fn">${r.slice(0, 15).map(f => `<span class="fp">${av(f.av, f.name)}${esc(f.name)}</span>`).join("") || '<span class="mute">-</span>'}${tot > r.length ? `<span class="mute">+${tot - r.length} more</span>` : ""}</div></div>`;
}).join("")}`;

const _lr12 = liveRoom, _la12 = liveAns;
liveRoom = function (z) { if (!CFG.LIVE_WS) return _lr12(z); liveSock(z); };
liveAns = async function (qid, k) {
  if (LV?.ws) { try { LV.sock.send(JSON.stringify({ t: "ans", q: qid, c: k })); } catch (e) { toast("Connection lost. Reconnecting..."); } return; }
  return _la12(qid, k);
};
function liveSock(z) {
  stopAll(); const lv = LV = { z, id: z.id, st: null, sig: "", at: Date.now(), ws: true };
  lv.tm = setInterval(liveTick, 1000);
  const fallback = () => { if (LV === lv) { stopAll(); _lr12(z); } };      // live server not reachable: use the database way
  const open = async () => {
    if (LV !== lv) return;
    const { data } = await sb.auth.getSession(), ws = new WebSocket(CFG.LIVE_WS.replace(/\/$/, "") + "/live/" + z.id); lv.sock = ws;
    const guard = setTimeout(() => { if (!lv.heard && LV === lv) { try { ws.close(); } catch (e) { } fallback(); } }, 10000);
    ws.onopen = () => ws.send(JSON.stringify({ t: "hello", token: data?.session?.access_token }));
    ws.onmessage = e => { lv.heard = true; clearTimeout(guard); onMsg(JSON.parse(e.data)); };
    ws.onclose = () => { clearTimeout(guard); if (LV === lv && !lv.over) setTimeout(open, 1500 + Math.random() * 2500); };
    ws.onerror = () => { };
  };
  const onMsg = m => {
    const st = lv.st;
    if (m.t === "wait") { lv.st = { status: "waiting", starts_in: m.starts_in, n: m.n }; lv.at = Date.now(); drawLive(); }
    else if (m.t === "q") { lv.st = { status: "live", idx: m.idx, n: m.n, phase: m.phase || "answer", rem: m.rem, q: m.q, mine: m.mine ?? null, feed: m.feed || null, counts: m.counts || null, correct: m.correct ?? null, exp: m.exp || null }; lv.at = Date.now(); drawLive(); }
    else if (m.t === "ack") { if (st?.idx === m.idx) { st.mine = m.c; drawLive(); } }
    else if (m.t === "agg") { if (st?.idx === m.idx && st.phase === "answer") { st.counts = m.counts; st.feed = m.feed; drawLive(); } }
    else if (m.t === "reveal") { if (st?.idx !== m.idx) return; Object.assign(st, { phase: "reveal", rem: m.rem, correct: m.correct, exp: m.exp, counts: m.counts, feed: m.feed }); lv.at = Date.now(); drawLive(); }
    else if (m.t === "end") { lv.over = true; stopAll(); drawFinal(lv); }
    else if (m.t === "error") { toast(m.error); if (!st) { lv.over = true; if (/join|login|course|found/i.test(m.error)) { stopAll(); app.innerHTML = `<p class="mute">${esc(m.error)}</p>`; } else fallback(); } }
  };
  open();
}
