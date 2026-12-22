/* Exam's Target part 3/6 */
/* ---- test + practice ---- */
function drawQ() {
  const { z, qs, i } = Q, q = qs[i], pr = z.mode === "practice", n = qs.length, r = Q.res[q.id];
  Q.seen.add(i);
  const done = Object.keys(Q.ans).length;
  const strip = qs.map((x, k) => `<button class="nb ${Q.ans[x.id] != null ? "a" : Q.seen.has(k) ? "v" : ""} ${Q.flag.has(k) ? "f" : ""} ${k === i ? "c" : ""}" onclick="Q.i=${k};drawQ()">${k + 1}</button>`).join("");
  const opts = q.options.map((o, k) => `<button class="opt ${pr ? (r ? (k === r.c ? "ok" : k === r.p ? "no" : "") : "") : Q.ans[q.id] === k ? "sel" : ""}" ${pr && r ? "disabled" : ""} onclick="pick(${k})">${L[k]}. ${esc(o)}</button>`).join("");
  app.innerHTML = `<div class="qh"><b>Q ${i + 1}/${n}</b>${pr ? `<span class="mute">${f2(Q.sc * Q.z.marks - Q.wr * Q.z.neg)} marks</span>` : `<span id="tm" class="tm"></span>`}</div>
  ${pr ? `<div class="pbar"><i style="width:${i / n * 100}%"></i></div>` : `<div class="sum"><span>\u2713 ${done} answered</span><span>${n - Q.seen.size} not seen</span><span>\u2691 ${Q.flag.size} marked</span><span>${n - done} left</span></div><div class="strip">${strip}</div>`}
  <h2 class="qq">${esc(q.q)}</h2>${opts}${pr && r?.e ? `<p class="exp">${esc(r.e)}</p>` : ""}
  <div class="qn">${i ? `<button class="out" onclick="Q.i--;drawQ()">Back</button>` : "<span></span>"}${pr ? "" : `<button class="out" onclick="flagQ()">${Q.flag.has(i) ? "Unmark" : "\u2691 Mark for review"}</button>`}<button class="pri" onclick="nextQ()">${i === n - 1 ? "Submit" : "Next"}</button></div>
  ${!pr && Q.ans[q.id] != null ? `<button class="lnk" onclick="clearA()">Clear answer</button>` : ""}`;
  tick();
}
async function pick(k) {
  const q = Q.qs[Q.i];
  if (Q.z.mode === "practice") {
    if (Q.res[q.id]) return;
    const { data, error } = await sb.rpc("check_answer", { p_question: q.id, p_choice: k });
    if (error) return toast(error.message);
    Q.res[q.id] = { c: data.correct, e: data.explanation, p: k }; if (k === data.correct) Q.sc++; else Q.wr++;
    return drawQ();
  }
  Q.ans[q.id] = k; drawQ();
}
const clearA = () => { delete Q.ans[Q.qs[Q.i].id]; drawQ(); };
const flagQ = () => { Q.flag.has(Q.i) ? Q.flag.delete(Q.i) : Q.flag.add(Q.i); drawQ(); };
function nextQ() {
  if (Q.i < Q.qs.length - 1) { Q.i++; return drawQ(); }
  if (Q.z.mode === "practice") return finish();
  const n = Q.qs.length, d = Object.keys(Q.ans).length;
  ask("Submit quiz?", `Answered ${d} of ${n}. Not answered: ${n - d}. Marked for review: ${Q.flag.size}.`, "Submit", finish);
}
function tick() {
  if (!Q || Q.z.mode !== "test" || view() !== "play") { if (Q) clearInterval(Q.tm); return; }
  const l = Math.max(0, Math.round((Q.end - Date.now()) / 1000)), t = $("#tm");
  if (t) t.textContent = mmss(l);
  if (!l) finish();
}
async function finish() {
  if (!Q || Q.done) return; Q.done = 1; clearInterval(Q.tm); document.querySelectorAll(".mdl").forEach(m => m.remove());
  const z = Q.z, n = Q.qs.length, secs = Math.round((Date.now() - Q.t0) / 1000), big = 'style="width:auto;min-width:72px;padding:0 18px;border-radius:36px;font-size:22px"';
  if (z.mode === "practice") await sb.rpc("save_practice", { p_quiz: z.id, p_score: Q.sc * z.marks - Q.wr * z.neg, p_total: n * z.marks });
  if (z.mode === "practice") return app.innerHTML = `<div class="acc"><div class="av" ${big}>${f2(Q.sc * z.marks - Q.wr * z.neg)}/${f2(n * z.marks)}</div><h2>Practice complete</h2><p class="mute">Correct ${Q.sc} - Wrong ${Q.wr} - Skipped ${n - Q.sc - Q.wr}${+z.neg ? " - negative marking " + f2(z.neg) + " per wrong" : ""}</p></div><div class="qn"><a class="out btn" href="#quiz">All quizzes</a><button class="pri" onclick="play('${z.id}')">Practice again</button></div>`;
  app.innerHTML = '<p class="mute">Checking answers...</p>';
  const { data, error } = await sb.rpc("submit_attempt", { p_quiz: z.id, p_answers: Q.ans, p_secs: secs });
  if (error) { if (/pass/i.test(error.message)) { passPopup(z.course_id || ""); return play(z.id); } toast(error.message); return location.hash = "#quiz"; }
  const { data: b } = await sb.from("quiz_board").select("*").eq("quiz_id", z.id).order("score", { ascending: false }).order("secs").limit(10);
  app.innerHTML = `<div class="acc"><div class="av" ${big}>${f2(data.score)}/${f2(data.total)}</div><h2>Quiz complete</h2><p class="mute">Correct ${data.correct} - Wrong ${data.wrong} - Skipped ${data.skipped} - ${dur(secs)}${+z.neg ? " - negative marking " + f2(z.neg) + " per wrong" : ""}</p></div>
  <h2 class="ph">Top 10: ${esc(z.title)}</h2>${board(b)}<div class="qn"><a class="out btn" href="#quiz">All quizzes</a><button class="pri" onclick="play('${z.id}')">Try again</button></div>`;
}

/* ---- live quiz: the server decides the current question ---- */
function liveRoom(z) {
  LV = { z, id: z.id, st: null, sig: "", at: Date.now() };
  poll(); LV.pl = setInterval(poll, 1500); LV.tm = setInterval(liveTick, 1000);
}
async function poll() {
  const lv = LV; if (!lv || view() !== "play") return stopAll();
  const { data, error } = await sb.rpc("live_state", { p_quiz: lv.id });
  if (LV !== lv) return;
  if (error) { app.innerHTML = `<p class="mute">${esc(error.message)}</p>`; return stopAll(); }
  lv.st = data; lv.at = Date.now();
  if (data.status === "finished") { stopAll(); return drawFinal(lv); }
  const sig = JSON.stringify([data.status, data.idx, data.phase, data.mine, data.feed?.length, data.counts]);
  if (sig !== lv.sig) { lv.sig = sig; drawLive(); }
}
function liveTick() {
  const s = LV?.st, t = $("#tm"); if (!s || !t) return;
  const e = Math.round((Date.now() - LV.at) / 1000);
  t.textContent = s.status === "waiting" ? hms(Math.max(0, s.starts_in - e)) : Math.max(0, s.rem - e) + "s";
}
function drawLive() {
  const s = LV.st, z = LV.z;
  if (s.status === "waiting") {
    app.innerHTML = `<div class="acc"><i class="bd live">LIVE</i><h2>${esc(z.title)}</h2><p class="mute">Quiz starts in</p><div class="cd" id="tm"></div><p class="mute">Stay on this page. Everyone gets the same question at the same time.</p></div>`;
    return liveTick();
  }
  const q = s.q, ans = s.mine != null, rev = s.phase === "reveal", tot = (s.counts || []).reduce((a, c) => a + c.cnt, 0) || 1;
  app.innerHTML = `<div class="qh"><b>Q ${s.idx + 1}/${s.n} <i class="bd live">LIVE</i></b><span id="tm" class="tm"></span></div><div class="pbar"><i style="width:${s.idx / s.n * 100}%"></i></div>
  <h2 class="qq">${esc(q.q)}</h2>${q.options.map((o, k) => { const c = rev ? (k === s.correct ? "ok" : k === s.mine ? "no" : "") : s.mine === k ? "sel" : "", ct = s.counts ? s.counts[k].cnt : null;
    return `<button class="opt ${c}" ${ans || rev ? "disabled" : ""} onclick="liveAns('${q.id}',${k})">${L[k]}. ${esc(o)}${ct != null ? ` <span class="mute">- ${ct} (${Math.round(ct / tot * 100)}%)</span>` : ""}</button>`; }).join("")}
  ${!ans && !rev ? `<p class="mute">Answer before the timer ends.</p>` : ""}${ans && !rev ? `<p class="mute">Answer locked. Waiting for the others...</p>` : ""}
  ${rev && !ans ? `<p class="mute">You did not answer this one.</p>` : ""}${rev && s.exp ? `<p class="exp">${esc(s.exp)}</p>` : ""}
  ${s.feed ? `<h2 class="ph">Live answers</h2><div class="list">${s.feed.map(f => `<div class="item"><span class="bl">${av(f.av, f.name)}${esc(f.name)}</span><b>${L[f.choice]}</b></div>`).join("")}</div>` : ""}`;
  liveTick();
}
async function liveAns(qid, k) {
  const { error } = await sb.rpc("live_answer", { p_question: qid, p_choice: k });
  if (error) toast(error.message);
  poll();
}
/* ---- admin: create quiz (JSON file or pasted lines), manage ---- */
const _admin = admin;
admin = async () => { await _admin(); if (isAdmin()) await quizAdmin(); };
function parseQs(t) {
  t = t.trim(); let rows;
  if (t[0] === "[" || t[0] === "{") { let j = JSON.parse(t); j = Array.isArray(j) ? j : j.questions; rows = j.map(x => ({ q: x.q || x.question, o: x.o || x.options, a: x.a ?? x.answer, e: x.e || x.explanation || null })); }
  else rows = t.split("\n").map(s => s.trim()).filter(Boolean).map(l => { const p = l.split("|").map(x => x.trim()); return { q: p[0], o: p.slice(1, 5), a: p[5], e: p[6] || null }; });
  rows.forEach((r, i) => {
    const a = typeof r.a === "number" ? r.a : "ABCD".indexOf(String(r.a || "").trim().toUpperCase());
    if (!r.q || !Array.isArray(r.o) || r.o.length !== 4 || r.o.some(x => !String(x).trim()) || !(a >= 0 && a < 4)) throw new Error("Question " + (i + 1) + " is not in the right format");
    r.a = a; r.o = r.o.map(String);
  });
  if (!rows.length) throw new Error("No questions found");
  return rows;
}
const qSet = async (id, v) => { await sb.from("quizzes").update(v).eq("id", id); admin(); };
async function qResched(id) {
  const v = prompt("New start time, e.g. 2026-12-10 21:00 (your local time)"); if (!v) return;
  const d = new Date(v.replace(" ", "T")); if (isNaN(d)) return toast("Wrong format");
  await sb.from("live_answers").delete().eq("quiz_id", id);
  await sb.from("quizzes").update({ starts_at: d.toISOString() }).eq("id", id); toast("Rescheduled"); admin();
}
