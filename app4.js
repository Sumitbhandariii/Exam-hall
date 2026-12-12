/* Exam's Target part 4/6: quiz pages, library, free corner */
const PER = { daily: 1, weekly: 7, monthly: 30 };
const pb = z => z.period && z.period !== "normal" ? `<i class="bd per">${z.period.toUpperCase()}</i> ` : "";
const alive = z => !z.expires_at || new Date(z.expires_at) > new Date();
async function loadQuizzes() {
  const { data } = await sb.from("quizzes").select("*").eq("active", true).order("created_at", { ascending: false });
  QL = (data || []).filter(alive);
}
const chipRow = (list, cur, fn) => `<div class="chips">${list.map(c => `<button class="chip ${c[0] === cur ? "on" : ""}" data-v="${esc(c[0])}" onclick="${fn}(this.dataset.v)">${esc(c[1])}</button>`).join("")}</div>`;
const liveSt = z => { const s = new Date(z.starts_at).getTime(), e = s + z.qcount * (z.q_secs + 6) * 1000, n = Date.now(); return n < s ? "Starts " + new Date(s).toLocaleString() : n < e ? "LIVE NOW" : "Ended - attempt once"; };
const qMeta = z => `${esc(z.category)}${z.pyq ? " - PYQ" : ""} - ${z.qcount} questions - ${z.mode === "live" && z.starts_at ? liveSt(z) : z.mode === "test" ? z.minutes + " min" : "no timer"}${+z.neg ? " - negative " + f2(z.neg) : ""} - ${z.price > 0 ? "\u20B9" + z.price : "FREE"}`;
const qRow = z => `<div class="item"><div>${badge(z)} ${pb(z)}<b>${esc(z.title)}</b>${OWNQ.has(z.id) ? ' <span class="own">Purchased</span>' : ""}<p class="mute">${qMeta(z)}</p></div><button class="pri sm" onclick="location.hash='#q/${z.id}'">${locked(z) ? "Buy" : "Open"}</button></div>`;
const pcard = p => `<a class="card" href="#p/${p.id}"><div class="im">${img(p)}${p.is_free ? '<i class="tag">FREE</i>' : off(p) ? `<i class="tag g">${off(p)}% OFF</i>` : ""}</div><div class="b"><small>${esc(p.category)}${p.pyq ? " - PYQ" : ""}</small><h3>${esc(p.name)}</h3><div class="pl">${priceHTML(p)}</div>${OWN.has(p.id) ? '<span class="own">Purchased</span>' : ""}</div></a>`;

/* ---- home (free corner is its own page) ---- */
const _home = home;
home = function (free) { if (free) return freePage(); _home(0); app.insertAdjacentHTML("beforeend", adBox()); };

/* ---- quiz tab ---- */
let qf = { c: "All", p: "all" }, QXC = null;
const setQP = v => { qf.p = v; quizHome(true); }, setQC = v => { qf.c = v; quizHome(true); };
async function quizHome(keep) {
  if (!keep) {
    qf = { c: "All", p: "all" }; app.innerHTML = '<h2 class="ph">Quiz</h2><p class="mute">Loading...</p>'; await loadQuizzes();
    const d = QL.filter(z => z.period === "daily" && z.mode !== "live").slice(0, 2);
    const [tops, ob] = await Promise.all([Promise.all(d.map(z => sb.from("quiz_board").select("*").eq("quiz_id", z.id).order("score", { ascending: false }).order("secs").limit(3))), sb.from("overall_board").select("*").order("points", { ascending: false }).limit(10)]);
    QXC = { d, tops, ob: ob.data };
  }
  const live = QL.filter(z => z.mode === "live"), rest = QL.filter(z => z.mode !== "live");
  const cats = ["All", ...new Set(rest.map(z => z.category))];
  const list = rest.filter(z => (qf.c === "All" || z.category === qf.c) && (qf.p === "all" || (qf.p === "free") === (z.price <= 0)));
  app.innerHTML = `<h2 class="ph">Quiz</h2>
  ${QXC.d.map((z, i) => `<h2 class="ph">Daily quiz</h2><div class="list">${qRow(z)}</div><p class="mute" style="margin:10px 0 6px">Top 3 today</p>${board(QXC.tops[i].data)}`).join("")}
  ${live.length ? `<h2 class="ph">Live quizzes</h2><div class="list">${live.map(qRow).join("")}</div>` : ""}${adBox()}
  <h2 class="ph">All quizzes</h2>${chipRow([["all", "All"], ["free", "Free"], ["paid", "Paid"]], qf.p, "setQP")}${chipRow(cats.map(c => [c, c]), qf.c, "setQC")}
  <div class="list">${list.map(qRow).join("") || '<div class="item mute">No quizzes here.</div>'}</div>
  <h2 class="ph">Top scorers</h2>${board(QXC.ob)}`;
}

/* ---- quiz intro page (top 3, rules, start / buy) ---- */
let QI = null;
async function play(id) {
  stopAll(); app.innerHTML = '<p class="mute">Loading...</p>';
  const { data: z } = await sb.from("quizzes").select("*").eq("id", id).single();
  if (!z || (!alive(z) && !isAdmin() && !OWNQ.has(id))) return app.innerHTML = '<p class="mute">Quiz not found or expired.</p>';
  QI = z; const lv = z.mode === "live", once = z.period !== "normal";
  const [bd, mine] = await Promise.all([
    sb.from(lv ? "live_board" : "quiz_board").select("*").eq("quiz_id", id).order("score", { ascending: false }).order(lv ? "ms" : "secs").limit(3),
    user ? sb.from("attempts").select("score,total").eq("quiz_id", id).order("score", { ascending: false }).limit(1) : { data: [] }]);
  const m = mine.data?.[0];
  const chk = user && z.mode !== "practice" ? (await sb.rpc("attempt_check", { p_quiz: id })).data : null;
  const act = z.course_id && locked(z) ? `<p class="mute">This quiz is part of a course.</p><button class="pri" onclick="location.hash='#course/${z.course_id}'">View course</button>`
    : locked(z) ? `<button class="pri" onclick="${user ? `buyQuiz('${id}')` : `needLogin('#q/${id}')`}">Buy for \u20B9${z.price}</button>`
    : chk ? `<p class="mute">${m ? "Your score: <b>" + f2(m.score) + "/" + f2(m.total) + "</b>. " : ""}${esc(chk)}</p>${/pass/i.test(chk) ? `<button class="pri" onclick="passPopup('${z.course_id || ""}')">Get a pass to re-attempt</button>` : ""}`
    : `<button class="pri" onclick="startQ()">${lv ? "Open live room" : m ? "Re-attempt" : z.mode === "practice" ? "Start practice" : "Start quiz"}</button>`;
  app.innerHTML = `<div class="qh"><span>${badge(z)} ${pb(z)}</span><span class="mute">${esc(z.category)}${z.pyq ? " - PYQ" : ""}</span></div><h1 class="t">${esc(z.title)}</h1>
  <ul class="feat"><li>${z.qcount} questions${z.mode === "test" ? ", " + z.minutes + " minutes" : lv ? ", " + z.q_secs + " seconds each" : ", instant answer after each question"}</li>
  <li>${f2(z.marks)} mark per correct answer${+z.neg ? ", minus " + f2(z.neg) + " per wrong answer" : ", no negative marking"}</li>${lv ? `<li>${liveSt(z)}</li>` : ""}${z.mode !== "practice" ? `<li>${z.reattempt === "none" ? "Re-attempt not allowed" : "Re-attempt: " + (z.reattempt === "pass" ? "pass holders only" : "everyone") + ", up to " + z.max_reattempts}</li>` : ""}${z.expires_at ? `<li>Available until ${new Date(z.expires_at).toLocaleString()}</li>` : ""}<li>${z.price > 0 ? "\u20B9" + z.price : "Free"}</li></ul>
  <div class="acc">${act}</div><h2 class="ph">Top 3</h2>${board(bd.data)}${adBox()}${isAdmin() ? `<div class="acc"><button class="out" onclick="qDel('${id}')">Delete this quiz</button></div>` : ""}`;
}
async function startQ() {
  const z = QI;
  if (!user) return needLogin("#q/" + z.id);
  if (locked(z)) return buyQuiz(z.id);
  if (z.mode === "live") return liveRoom(z);
  const { data: qs, error } = await sb.from("questions").select("*").eq("quiz_id", z.id).order("pos");
  if (error || !qs?.length) return toast(error?.message || "No questions found");
  beginQ(z, qs);
}
function beginQ(z, qs) {
  stopAll();
  Q = { z, qs, i: 0, ans: {}, res: {}, seen: new Set(), flag: new Set(), t0: Date.now(), end: Date.now() + z.minutes * 60000, done: 0, sc: 0 };
  if (z.mode === "test") Q.tm = setInterval(tick, 1000);
  drawQ();
}

/* ---- live quiz: after it ends ---- */
const reviewHTML = (items, played) => items.map((x, i) => `<div class="rv"><b>${i + 1}. ${esc(x.q)}</b>${x.options.map((o, k) => `<div class="opt ${k === x.correct ? "ok" : k === x.mine ? "no" : ""}">${L[k]}. ${esc(o)}${k === x.mine ? " (your answer)" : ""}</div>`).join("")}${played && x.mine == null ? '<p class="mute">Not answered</p>' : ""}${x.exp ? `<p class="exp">${esc(x.exp)}</p>` : ""}</div>`).join("");
async function drawFinal(lv) {
  const id = lv.id;
  const [a, c, rv] = await Promise.all([sb.from("live_board").select("*").eq("quiz_id", id).order("score", { ascending: false }).order("ms").limit(20), sb.from("live_board").select("*", { count: "exact", head: true }).eq("quiz_id", id), sb.rpc("live_review", { p_quiz: id })]);
  const r = rv.data || {};
  app.innerHTML = `<div class="acc"><i class="bd live">LIVE</i><h2>${esc(lv.z.title)}: final results</h2><p class="mute">${c.count || 0} players took part</p></div>${board(a.data)}
  ${r.items ? `<h2 class="ph">Answers</h2>${reviewHTML(r.items, r.played)}` : !r.played && !r.attempted ? `<div class="acc"><p class="mute">You did not play this live quiz. You can attempt it once now.</p><button class="pri" onclick="liveReplay('${id}')">Attempt once now</button></div>` : ""}
  <div class="qn"><a class="out btn" href="#quiz">All quizzes</a></div>${adBox()}`;
}
async function liveReplay(id) {
  const { data, error } = await sb.rpc("live_replay", { p_quiz: id });
  if (error) return /pass/i.test(error.message) ? passPopup(QI?.course_id || "") : toast(error.message);
  beginQ({ ...QI, mode: "test", minutes: Math.max(1, Math.ceil(data.length * QI.q_secs / 60)) }, data);
}

/* ---- library: bought PDFs, quizzes and tests ---- */
let lf = { t: "all", c: "All" }, LZ = [];
const setLT = v => { lf.t = v; library(true); }, setLC = v => { lf.c = v; library(true); };
async function library(keep) {
  if (!user) return needLogin("#library");
  if (!keep) { lf = { t: "all", c: "All" }; app.innerHTML = '<h2 class="ph">My Library</h2><p class="mute">Loading...</p>'; LZ = await ownedQuizzes(); }
  const items = [...PS.filter(p => OWN.has(p.id)).map(p => ({ k: "pdf", p, cat: p.category, ty: "PDF" })), ...LZ.map(z => ({ k: "quiz", z, cat: z.category, ty: z.mode === "test" ? "TEST" : z.mode === "live" ? "LIVE" : "QUIZ" }))];
  const types = ["all", ...new Set(items.map(i => i.ty))], cats = ["All", ...new Set(items.map(i => i.cat))];
  const l = items.filter(i => (lf.t === "all" || i.ty === lf.t) && (lf.c === "All" || i.cat === lf.c));
  app.innerHTML = `<h2 class="ph">My Library</h2>${items.length ? chipRow(types.map(t => [t, t === "all" ? "All" : t]), lf.t, "setLT") + chipRow(cats.map(c => [c, c]), lf.c, "setLC") : ""}
  ${l.length ? `<div class="list">${l.map(i => i.k === "pdf" ? `<div class="item"><a class="mini" href="#p/${i.p.id}">${img(i.p)}<div><i class="bd">PDF</i> <b>${esc(i.p.name)}</b><p class="mute">${esc(i.cat)}</p></div></a><div class="acts"><button onclick="location.hash='#read/${i.p.id}'">Read</button><button onclick="dl('${i.p.id}')">Download</button></div></div>`
    : `<div class="item"><div><i class="bd ${i.z.mode}">${i.ty}</i> <b>${esc(i.z.title)}</b><p class="mute">${esc(i.cat)} - ${i.z.qcount} questions</p></div><button class="pri sm" onclick="location.hash='#q/${i.z.id}'">Open</button></div>`).join("")}</div>` : `<p class="mute">Nothing here yet. Everything you buy appears here, every time you login.</p>`}${adBox()}`;
}

/* ---- free corner: quizzes + PDFs + PYQ ---- */
let ff = { t: "all", c: "All" };
const setFT = v => { ff = { t: v, c: "All" }; freePage(true); }, setFC = v => { ff.c = v; freePage(true); };
async function freePage(keep) {
  if (!keep) { ff = { t: "all", c: "All" }; app.innerHTML = '<h2 class="ph">Free corner</h2><p class="mute">Loading...</p>'; await loadQuizzes(); }
  const it = [...PS.filter(p => p.active && p.is_free).map(p => ({ k: "pdf", p, cat: p.category, pyq: p.pyq })), ...QL.filter(z => z.price <= 0 && z.mode !== "live").map(z => ({ k: "quiz", z, cat: z.category, pyq: z.pyq }))];
  const tf = it.filter(i => ff.t === "all" || ff.t === i.k || (ff.t === "pyq" && i.pyq));
  const cats = ["All", ...new Set(tf.map(i => i.cat))], l = tf.filter(i => ff.c === "All" || i.cat === ff.c);
  const pdfs = l.filter(i => i.k === "pdf"), qz = l.filter(i => i.k === "quiz");
  app.innerHTML = `<h2 class="ph">Free corner</h2>${chipRow([["all", "All"], ["quiz", "Quizzes"], ["pdf", "PDFs"], ["pyq", "PYQ"]], ff.t, "setFT")}${chipRow(cats.map(c => [c, c]), ff.c, "setFC")}
  ${pdfs.length ? `<h2 class="ph">PDFs</h2><div class="grid">${pdfs.map(i => pcard(i.p)).join("")}</div>` : ""}${qz.length ? `<h2 class="ph">Quizzes</h2><div class="list">${qz.map(i => qRow(i.z)).join("")}</div>` : ""}${l.length ? "" : '<p class="mute">Nothing here yet.</p>'}${adBox()}`;
}

/* ---- admin: create quiz (daily / weekly / monthly, PYQ, negative marking) ---- */
async function quizAdmin() {
  const { data } = await sb.from("quizzes").select("*").order("created_at", { ascending: false });
  app.insertAdjacentHTML("beforeend", `<h2 class="ph">Create quiz</h2><form class="f" onsubmit="saveQuiz(event)">
  <label>Title<input name="t" required></label>
  <div class="two"><label>Category<input name="c" placeholder="e.g. SSC, Hindi"></label>
  <label>Type<select name="mode" onchange="$('#lvf').hidden=this.value!=='live';$('#mnf').hidden=this.value!=='test'"><option value="test">Test (timer, leaderboard)</option><option value="practice">Practice (instant answer)</option><option value="live">Live (everyone together)</option></select></label></div>
  <label>Repeat type<select name="period"><option value="normal">Normal (stays until you delete it)</option><option value="daily">Daily (one attempt, deleted after 24 hours)</option><option value="weekly">Weekly (one attempt, deleted after 7 days)</option><option value="monthly">Monthly (one attempt, deleted after 30 days)</option></select></label>
  <div class="two"><label id="mnf">Time (minutes)<input name="min" type="number" min="1" value="10"></label><label>Add to course<select name="course">${courseOpts()}</select></label></div>
  <div class="two"><label>Course topic (category)<input name="section" placeholder="e.g. Hindi, Maths"></label><label>Re-attempt<select name="reat"><option value="pass">Pass holders only</option><option value="all">Everyone</option><option value="none">Not allowed</option></select></label></div>
  <label>Max re-attempts after the first attempt<input name="maxr" type="number" min="0" value="3"></label>
  <div class="two" id="lvf" hidden><label>Live start time<input name="start" type="datetime-local"></label><label>Seconds per question<input name="qsecs" type="number" min="5" value="20"></label></div>
  <div class="two"><label>Marks per correct<input name="marks" type="number" min="0.1" step="0.01" value="1"></label>
  <label class="ck"><input type="checkbox" name="negon" onchange="$('#ngf').hidden=!this.checked"> Negative marking</label></div>
  <label id="ngf" hidden>Marks cut per wrong answer (0.25 = 4 wrong cut 1 mark)<input name="neg" type="number" min="0" step="0.01" value="0.25"></label>
  <label class="ck"><input type="checkbox" name="pyq"> PYQ (previous year questions)</label>
  <label>Questions file (.json)<input name="jf" type="file" accept=".json,.txt,application/json"></label>
  <label>Or paste questions<textarea name="qs" rows="5" placeholder="Question | A | B | C | D | B | optional explanation"></textarea></label>
  <details><summary>File format</summary><pre>[{"q":"15% of 200?","o":["20","25","30","35"],"a":"C","e":"optional explanation"}]</pre><p>Or one line per question: Question | A | B | C | D | correct letter | explanation</p></details>
  <button class="pri">Create quiz</button></form>
  <h2 class="ph">Quizzes</h2><div class="list">${(data || []).map(z => `<div class="item"><div>${badge(z)} ${pb(z)}<b>${esc(z.title)}</b><p class="mute">${esc(z.category)} - ${z.qcount} questions - ${z.price > 0 ? "\u20B9" + z.price : "free"}${z.active ? "" : " - hidden"}${z.mode === "live" && z.starts_at ? " - " + new Date(z.starts_at).toLocaleString() : ""}${z.expires_at ? " - expires " + new Date(z.expires_at).toLocaleString() : ""}</p></div>
  <div class="acts"><button onclick="location.hash='#q/${z.id}'">Open</button><button onclick="qSet('${z.id}',{active:${!z.active}})">${z.active ? "Hide" : "Show"}</button>${z.mode === "live" ? `<button onclick="qResched('${z.id}')">Reschedule</button>` : ""}<button onclick="qDel('${z.id}')">Delete</button></div></div>`).join("") || '<div class="item mute">No quizzes yet.</div>'}</div>`);
}
async function saveQuiz(e) {
  e.preventDefault(); const E = e.target.elements, b = e.target.querySelector(".pri"); let zid = null;
  try {
    const f = E.jf.files[0], rows = parseQs(f ? await f.text() : E.qs.value), mode = E.mode.value, per = E.period.value;
    if (mode === "live" && !E.start.value) throw new Error("Choose the live start time");
    b.disabled = true;
    const base = mode === "live" ? new Date(E.start.value) : new Date();
    const { data: z, error } = await sb.from("quizzes").insert({ title: E.t.value, category: E.c.value || "General", mode, period: per, pyq: E.pyq.checked, expires_at: PER[per] ? new Date(+base + PER[per] * 864e5).toISOString() : null, minutes: +E.min.value || 10, marks: +E.marks.value || 1, neg: E.negon.checked ? +E.neg.value || 0 : 0, price: 0, course_id: E.course.value || null, section: E.section.value.trim() || null, reattempt: E.reat.value, max_reattempts: +E.maxr.value || 0, starts_at: mode === "live" ? base.toISOString() : null, q_secs: +E.qsecs.value || 20, qcount: rows.length }).select().single();
    if (error) throw error; zid = z.id;
    const { data: qs, error: e2 } = await sb.from("questions").insert(rows.map((r, i) => ({ quiz_id: z.id, q: r.q, options: r.o, pos: i, explanation: r.e }))).select();
    if (e2) throw e2;
    const { error: e3 } = await sb.from("answer_keys").insert(qs.map(q => ({ question_id: q.id, correct: rows[q.pos].a })));
    if (e3) throw e3;
    toast("Quiz created"); admin();
  } catch (x) { if (zid) await sb.from("quizzes").delete().eq("id", zid); toast(x.message); b.disabled = false; }
}
async function qDel(id) {
  if (!confirm("Delete this quiz and all its scores?")) return;
  const { error } = await sb.from("quizzes").delete().eq("id", id);
  if (error) return toast(error.message);
  toast("Quiz deleted"); location.hash === "#admin" ? admin() : location.hash = "#quiz";
                                                                                                                                        }
    
