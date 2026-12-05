/* ExamEdge part 3/3 */
/* ---- test + practice ---- */
async function play(id) {
  if (!user) return needLogin("#q/" + id);
  stopAll(); app.innerHTML = '<p class="mute">Loading...</p>';
  const { data: z } = await sb.from("quizzes").select("*").eq("id", id).single();
  if (!z) return app.innerHTML = '<p class="mute">Quiz not found.</p>';
  if (locked(z)) return app.innerHTML = `<div class="acc"><h2>${esc(z.title)}</h2><p class="mute">This is a paid quiz.</p><button class="pri" onclick="buyQuiz('${id}')">Buy for \u20B9${z.price}</button></div>`;
  if (z.mode === "live") return liveRoom(z);
  const { data: qs } = await sb.from("questions").select("*").eq("quiz_id", id).order("pos");
  if (!qs?.length) return app.innerHTML = '<p class="mute">No questions found.</p>';
  Q = { z, qs, i: 0, ans: {}, res: {}, seen: new Set(), flag: new Set(), t0: Date.now(), end: Date.now() + z.minutes * 60000, done: 0, sc: 0 };
  if (z.mode === "test") Q.tm = setInterval(tick, 1000);
  drawQ();
}
function drawQ() {
  const { z, qs, i } = Q, q = qs[i], pr = z.mode === "practice", n = qs.length, r = Q.res[q.id];
  Q.seen.add(i);
  const done = Object.keys(Q.ans).length;
  const strip = qs.map((x, k) => `<button class="nb ${Q.ans[x.id] != null ? "a" : Q.seen.has(k) ? "v" : ""} ${Q.flag.has(k) ? "f" : ""} ${k === i ? "c" : ""}" onclick="Q.i=${k};drawQ()">${k + 1}</button>`).join("");
  const opts = q.options.map((o, k) => `<button class="opt ${pr ? (r ? (k === r.c ? "ok" : k === r.p ? "no" : "") : "") : Q.ans[q.id] === k ? "sel" : ""}" ${pr && r ? "disabled" : ""} onclick="pick(${k})">${L[k]}. ${esc(o)}</button>`).join("");
  app.innerHTML = `<div class="qh"><b>Q ${i + 1}/${n}</b>${pr ? `<span class="mute">${Q.sc} correct</span>` : `<span id="tm" class="tm"></span>`}</div>
  ${pr ? `<div class="pbar"><i style="width:${i / n * 100}%"></i></div>` : `<div class="sum"><span>\u2713 ${done} answered</span><span>${n - Q.seen.size} not seen</span><span>\u2691 ${Q.flag.size} marked</span><span>${n - done} left</span></div><div class="strip">${strip}</div>`}
  <h2 class="qq">${esc(q.q)}</h2>${opts}${pr && r?.e ? `<p class="exp">${esc(r.e)}</p>` : ""}
  <div class="qn">${i ? `<button class="out" onclick="Q.i--;drawQ()">Back</button>` : "<span></span>"}${pr ? "" : `<button class="out" onclick="flagQ()">${Q.flag.has(i) ? "Unmark" : "\u2691 Mark for review"}</button>`}<button class="pri" ${pr && !r ? "disabled" : ""} onclick="nextQ()">${i === n - 1 ? "Submit" : "Next"}</button></div>
  ${!pr && Q.ans[q.id] != null ? `<button class="lnk" onclick="clearA()">Clear answer</button>` : ""}`;
  tick();
}
async function pick(k) {
  const q = Q.qs[Q.i];
  if (Q.z.mode === "practice") {
    if (Q.res[q.id]) return;
    const { data, error } = await sb.rpc("check_answer", { p_question: q.id, p_choice: k });
    if (error) return toast(error.message);
    Q.res[q.id] = { c: data.correct, e: data.explanation, p: k }; if (k === data.correct) Q.sc++;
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
  if (z.mode === "practice") return app.innerHTML = `<div class="acc"><div class="av" ${big}>${Q.sc}/${n}</div><h2>Practice complete</h2><p class="mute">${Math.round(Q.sc / n * 100)}% correct</p></div><div class="qn"><a class="out btn" href="#quiz">All quizzes</a><button class="pri" onclick="play('${z.id}')">Practice again</button></div>`;
  app.innerHTML = '<p class="mute">Checking answers...</p>';
  const { data, error } = await sb.rpc("submit_attempt", { p_quiz: z.id, p_answers: Q.ans, p_secs: secs });
  if (error) { toast(error.message); return location.hash = "#quiz"; }
  const { data: b } = await sb.from("quiz_board").select("*").eq("quiz_id", z.id).order("score", { ascending: false }).order("secs").limit(10);
  app.innerHTML = `<div class="acc"><div class="av" ${big}>${f2(data.score)}/${f2(data.total)}</div><h2>Quiz complete</h2><p class="mute">Correct ${data.correct} - Wrong ${data.wrong} - Skipped ${data.skipped} - ${secs}s${+z.neg ? " - negative marking " + f2(z.neg) + " per wrong" : ""}</p></div>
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
  ${s.feed ? `<h2 class="ph">Live answers</h2><div class="list">${s.feed.map(f => `<div class="item"><span>${esc(f.name)}</span><b>${L[f.choice]}</b></div>`).join("")}</div>` : ""}`;
  liveTick();
}
async function liveAns(qid, k) {
  const { error } = await sb.rpc("live_answer", { p_question: qid, p_choice: k });
  if (error) toast(error.message);
  poll();
}
async function drawFinal(lv) {
  const [a, c] = await Promise.all([sb.from("live_board").select("*").eq("quiz_id", lv.id).order("score", { ascending: false }).order("ms").limit(20), sb.from("live_board").select("*", { count: "exact", head: true }).eq("quiz_id", lv.id)]);
  app.innerHTML = `<div class="acc"><i class="bd live">LIVE</i><h2>${esc(lv.z.title)}: final results</h2><p class="mute">${c.count || 0} players took part</p></div>${board(a.data)}<div class="qn"><a class="out btn" href="#quiz">All quizzes</a></div>`;
}

/* ---- admin: create quiz (JSON file or pasted lines), manage ---- */
const _admin = admin;
admin = async () => { await _admin(); if (isAdmin()) await quizAdmin(); };
async function quizAdmin() {
  const { data } = await sb.from("quizzes").select("*").order("created_at", { ascending: false });
  app.insertAdjacentHTML("beforeend", `<h2 class="ph">Create quiz</h2><form class="f" onsubmit="saveQuiz(event)">
  <label>Title<input name="t" required></label>
  <div class="two"><label>Category<input name="c" placeholder="e.g. SSC"></label>
  <label>Type<select name="mode" onchange="$('#lvf').hidden=this.value!=='live';$('#mnf').hidden=this.value!=='test'"><option value="test">Test (timer, leaderboard)</option><option value="practice">Practice (instant answer)</option><option value="live">Live (everyone together)</option></select></label></div>
  <div class="two"><label id="mnf">Time (minutes)<input name="min" type="number" min="1" value="10"></label><label>Price \u20B9 (0 = free)<input name="price" type="number" min="0" value="0"></label></div>
  <div class="two" id="lvf" hidden><label>Live start time<input name="start" type="datetime-local"></label><label>Seconds per question<input name="qsecs" type="number" min="5" value="20"></label></div>
  <div class="two"><label>Marks per correct<input name="marks" type="number" min="0.1" step="0.01" value="1"></label>
  <label class="ck"><input type="checkbox" name="negon" onchange="$('#ngf').hidden=!this.checked"> Negative marking</label></div>
  <label id="ngf" hidden>Marks cut per wrong answer (0.25 = 4 wrong cut 1 mark)<input name="neg" type="number" min="0" step="0.01" value="0.25"></label>
  <label class="ck"><input type="checkbox" name="daily"> Show in Daily quiz</label>
  <label>Questions file (.json)<input name="jf" type="file" accept=".json,.txt,application/json"></label>
  <label>Or paste questions<textarea name="qs" rows="5" placeholder="Question | A | B | C | D | B | optional explanation"></textarea></label>
  <details><summary>File format</summary><pre>[{"q":"15% of 200?","o":["20","25","30","35"],"a":"C","e":"optional explanation"}]</pre><p>Or one line per question: Question | A | B | C | D | correct letter | explanation</p></details>
  <button class="pri">Create quiz</button></form>
  <h2 class="ph">Quizzes</h2><div class="list">${(data || []).map(z => `<div class="item"><div>${badge(z)} <b>${esc(z.title)}</b><p class="mute">${z.qcount} questions - ${z.price > 0 ? "\u20B9" + z.price : "free"}${z.daily ? " - daily" : ""}${z.active ? "" : " - hidden"}${z.mode === "live" && z.starts_at ? " - " + new Date(z.starts_at).toLocaleString() : ""}</p></div>
  <div class="acts"><button onclick="qSet('${z.id}',{active:${!z.active}})">${z.active ? "Hide" : "Show"}</button><button onclick="qSet('${z.id}',{daily:${!z.daily}})">${z.daily ? "Not daily" : "Daily"}</button>${z.mode === "live" ? `<button onclick="qResched('${z.id}')">Reschedule</button>` : ""}<button onclick="qDel('${z.id}')">Delete</button></div></div>`).join("") || '<div class="item mute">No quizzes yet.</div>'}</div>`);
}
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
async function saveQuiz(e) {
  e.preventDefault(); const E = e.target.elements, b = e.target.querySelector(".pri"); let zid = null;
  try {
    const f = E.jf.files[0], rows = parseQs(f ? await f.text() : E.qs.value), mode = E.mode.value;
    if (mode === "live" && !E.start.value) throw new Error("Choose the live start time");
    b.disabled = true;
    const { data: z, error } = await sb.from("quizzes").insert({ title: E.t.value, category: E.c.value || "General", mode, minutes: +E.min.value || 10, marks: +E.marks.value || 1, neg: E.negon.checked ? +E.neg.value || 0 : 0, price: +E.price.value || 0, daily: E.daily.checked, starts_at: mode === "live" ? new Date(E.start.value).toISOString() : null, q_secs: +E.qsecs.value || 20, qcount: rows.length }).select().single();
    if (error) throw error; zid = z.id;
    const { data: qs, error: e2 } = await sb.from("questions").insert(rows.map((r, i) => ({ quiz_id: z.id, q: r.q, options: r.o, pos: i, explanation: r.e }))).select();
    if (e2) throw e2;
    const { error: e3 } = await sb.from("answer_keys").insert(qs.map(q => ({ question_id: q.id, correct: rows[q.pos].a })));
    if (e3) throw e3;
    toast("Quiz created"); admin();
  } catch (x) { if (zid) await sb.from("quizzes").delete().eq("id", zid); toast(x.message); b.disabled = false; }
}
const qSet = async (id, v) => { await sb.from("quizzes").update(v).eq("id", id); admin(); };
async function qResched(id) {
  const v = prompt("New start time, e.g. 2026-12-10 21:00 (your local time)"); if (!v) return;
  const d = new Date(v.replace(" ", "T")); if (isNaN(d)) return toast("Wrong format");
  await sb.from("live_answers").delete().eq("quiz_id", id);
  await sb.from("quizzes").update({ starts_at: d.toISOString() }).eq("id", id); toast("Rescheduled"); admin();
}
async function qDel(id) {
  if (!confirm("Delete this quiz and its scores?")) return;
  const { error } = await sb.from("quizzes").delete().eq("id", id);
  if (error) toast("Can't delete a quiz that has orders. Hide it instead."); else admin();
}

/* ---- start: runs last, after every part is loaded ---- */
$("#q").oninput = e => { q = e.target.value; if (["home", "free"].includes(view())) drawGrid(); else location.hash = "#home"; };
window.addEventListener("hashchange", route);
sb.auth.onAuthStateChange((_e, s) => setTimeout(async () => {
  if (_e === "PASSWORD_RECOVERY") location.hash = "#reset";
  const u = s?.user || null, ch = u?.id !== user?.id, f = first;
  user = u; first = false;
  if (f) await loadProducts();
  if (ch || f) await loadOwn();
  const nx = user && localStorage.getItem("next");
  if (nx) { localStorage.removeItem("next"); if (location.hash !== nx) { location.hash = nx; return; } }
  if (ch || f) route();
}, 0));
                                   
