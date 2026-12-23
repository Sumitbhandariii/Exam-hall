/* Exam's Target part 12: free courses, delete course with content, edit quiz, attempt counts */
const isFreeC = id => COURSES.find(c => c.id === id)?.price === 0;

/* ---- delete a course: tick = delete everything inside too ---- */
function cDel(id) {
  const c = COURSES.find(x => x.id === id), d = document.createElement("div"); d.className = "mdl";
  d.innerHTML = `<div class="mbox"><h2>Delete course?</h2><p class="mute">${esc(c?.title || "")}</p><label class="ck"><input type="checkbox" id="cdall"> Also delete everything inside (PDFs and quizzes)</label><p class="mute sm2">Not ticked: the PDFs and quizzes stay, outside the course.</p><div class="qn"><button class="out" id="cdno">Cancel</button><button class="pri" id="cdyes">Delete</button></div></div>`;
  document.body.appendChild(d); d.querySelector("#cdno").onclick = () => d.remove();
  d.querySelector("#cdyes").onclick = async () => { const all = d.querySelector("#cdall").checked; d.remove(); await courseDelete(id, all); };
}
async function courseDelete(id, all) {
  const o = await sb.from("orders").select("id", { count: "exact", head: true }).eq("course_id", id);
  if (o.count) return toast("This course was bought, so it can't be deleted. Hide it instead.");
  let kept = 0;
  if (all) for (const t of ["quizzes", "products"]) { const r = await sb.from(t).delete().eq("course_id", id); if (r.error) { await sb.from(t).update({ course_id: null }).eq("course_id", id); kept++; } }
  const { error } = await sb.from("courses").delete().eq("id", id);
  if (error) return toast(error.message);
  toast("Course deleted" + (kept ? ". Items that were already bought were kept outside the course." : "")); await loadProducts(); admin();
}

/* ---- edit a quiz: details, mode, rules, questions, reset attempts ---- */
let qEditId = null, QE = null;
const qEdit = id => { qEditId = id; admin(); };
const _a11 = admin;
admin = async () => { await _a11(); if (isAdmin() && qEditId) await quizEditForm(); };
async function quizEditForm() {
  const { data: z } = await sb.from("quizzes").select("*").eq("id", qEditId).single();
  if (!z) { qEditId = null; return; }
  const { data: qs } = await sb.from("questions").select("*").eq("quiz_id", z.id).order("pos");
  const { data: ks } = (qs || []).length ? await sb.from("answer_keys").select("question_id,correct").in("question_id", qs.map(q => q.id)) : { data: [] };
  const keys = {}; (ks || []).forEach(k => keys[k.question_id] = k.correct); QE = { z, qs: qs || [], keys };
  const lines = QE.qs.map(q => [q.q, ...q.options, "ABCD"[keys[q.id]] || "A", q.explanation || ""].join(" | ")).join("\n");
  const sel = (v, a) => v === a ? "selected" : "", loc = z.starts_at ? new Date(new Date(z.starts_at) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : "";
  $(".stats").insertAdjacentHTML("afterend", `<details class="adsec" open id="qedit"><summary>Edit quiz: ${esc(z.title)}</summary><form class="f" onsubmit="saveQuizEdit(event)">
  <label>Title<input name="t" required value="${esc(z.title)}"></label>
  <div class="two"><label>Category<input name="c" value="${esc(z.category)}"></label><label>Type<select name="mode" onchange="$('#qelv').hidden=this.value!=='live';$('#qemn').hidden=this.value!=='test'"><option value="test" ${sel(z.mode, "test")}>Test</option><option value="practice" ${sel(z.mode, "practice")}>Practice</option><option value="live" ${sel(z.mode, "live")}>Live</option></select></label></div>
  <label>Description<textarea name="d" rows="2">${esc(z.description)}</textarea></label>
  <div class="two"><label>Add to course<select name="course">${courseOpts()}</select></label><label>Course topic<input name="section" value="${esc(z.section)}"></label></div>
  <label>Repeat type<select name="period">${["normal", "daily", "weekly", "monthly"].map(p => `<option value="${p}" ${sel(z.period, p)}>${p}</option>`).join("")}</select></label>
  <div class="two"><label id="qemn" ${z.mode === "test" ? "" : "hidden"}>Time (minutes)<input name="min" type="number" min="1" value="${z.minutes || 10}"></label><label>Marks per correct<input name="marks" type="number" min="0.1" step="0.01" value="${z.marks}"></label></div>
  <div class="two" id="qelv" ${z.mode === "live" ? "" : "hidden"}><label>Live start<input name="start" type="datetime-local" value="${loc}"></label><label>Seconds per question<input name="qsecs" type="number" min="5" value="${z.q_secs || 20}"></label></div>
  <div class="two"><label class="ck"><input type="checkbox" name="negon" ${+z.neg ? "checked" : ""} onchange="$('#qeng').hidden=!this.checked"> Negative marking</label><label id="qeng" ${+z.neg ? "" : "hidden"}>Cut per wrong<input name="neg" type="number" min="0" step="0.01" value="${+z.neg || 0.25}"></label></div>
  <div class="two"><label>Re-attempt<select name="reat"><option value="pass" ${sel(z.reattempt, "pass")}>Pass holders only</option><option value="all" ${sel(z.reattempt, "all")}>Everyone</option><option value="none" ${sel(z.reattempt, "none")}>Not allowed</option></select></label><label>Max re-attempts<input name="maxr" type="number" min="0" value="${z.max_reattempts ?? 3}"></label></div>
  <label class="ck"><input type="checkbox" name="pyq" ${z.pyq ? "checked" : ""}> PYQ</label>
  <label class="ck"><input type="checkbox" name="feat" ${z.featured ? "checked" : ""}> Show its toppers at the top of the course page (only inside a course)</label>
  <label>Questions (one per line: Question | A | B | C | D | correct letter | explanation)<textarea name="qs" rows="10">${esc(lines)}</textarea></label>
  <label class="ck"><input type="checkbox" name="reset"> Reset all attempts and scores of this quiz</label>
  <button class="pri">Save changes</button><button type="button" class="lnk" onclick="qEditId=null;admin()">Cancel</button></form></details>`);
  $("#qedit [name=course]").value = z.course_id || "";
  setTimeout(() => $("#qedit").scrollIntoView({ behavior: "smooth" }), 60);
}
async function saveQuizEdit(ev) {
  ev.preventDefault(); const E = ev.target.elements, b = ev.target.querySelector(".pri"), { z: old, qs: cur, keys } = QE; b.disabled = true;
  try {
    const mode = E.mode.value, per = E.period.value, rows = parseQs(E.qs.value);
    if (mode === "live" && !E.start.value) throw new Error("Choose the live start time");
    const row = { title: E.t.value.trim(), category: E.c.value.trim() || "General", description: E.d.value.trim() || null, mode, period: per, pyq: E.pyq.checked, featured: !!E.course.value && E.feat.checked, minutes: +E.min.value || 10, marks: +E.marks.value || 1, neg: E.negon.checked ? +E.neg.value || 0 : 0, course_id: E.course.value || null, section: E.section.value.trim() || null, reattempt: E.reat.value, max_reattempts: +E.maxr.value || 0, q_secs: +E.qsecs.value || 20, starts_at: mode === "live" ? new Date(E.start.value).toISOString() : null, qcount: rows.length };
    if (per !== old.period) row.expires_at = PER[per] ? new Date(Date.now() + PER[per] * 864e5).toISOString() : null;
    let r = await sb.from("quizzes").update(row).eq("id", old.id); if (r.error) throw r.error;
    if (rows.length === cur.length) {            // same number of questions: change only what is different (keeps live answers)
      for (let i = 0; i < rows.length; i++) {
        const w = rows[i], q = cur[i];
        if (q.q !== w.q || JSON.stringify(q.options) !== JSON.stringify(w.o) || (q.explanation || null) !== (w.e || null)) { r = await sb.from("questions").update({ q: w.q, options: w.o, explanation: w.e }).eq("id", q.id); if (r.error) throw r.error; }
        if (keys[q.id] !== w.a) { r = await sb.from("answer_keys").upsert({ question_id: q.id, correct: w.a }); if (r.error) throw r.error; }
      }
    } else {                                      // different number: replace all questions
      r = await sb.from("questions").delete().eq("quiz_id", old.id); if (r.error) throw r.error;
      const ins = await sb.from("questions").insert(rows.map((w, i) => ({ quiz_id: old.id, q: w.q, options: w.o, pos: i, explanation: w.e }))).select("id,pos"); if (ins.error) throw ins.error;
      const k = await sb.from("answer_keys").insert(ins.data.map(x => ({ question_id: x.id, correct: rows[x.pos].a }))); if (k.error) throw k.error;
    }
    if (E.reset.checked) for (const t of ["attempts", "live_answers", "practice_scores"]) await sb.from(t).delete().eq("quiz_id", old.id);
    qEditId = null; toast("Quiz saved"); admin();
  } catch (x) { toast(x.message); b.disabled = false; }
}

/* ---- after a test: how many re-attempts are left ---- */
const _fin11 = finish;
finish = async function () {
  await _fin11();
  if (!Q || Q.z.mode === "live" || view() !== "play") return;
  const { data: st } = await sb.rpc("attempt_stats", { p_quiz: Q.z.id }); if (!st) return;
  const left = Math.max(0, st.max - Math.max(0, st.used - 1));
  $(".acc")?.insertAdjacentHTML("beforeend", `<p class="mute">Attempt ${st.used} done. ${st.policy === "none" ? "Re-attempt is not allowed." : left ? left + " re-attempt" + (left > 1 ? "s" : "") + " left." : "No re-attempts left."}</p>`);
};

/* ---- view the answers of your last test attempt ---- */
async function viewLast(id) {
  app.innerHTML = '<p class="mute">Loading...</p>';
  const { data, error } = await sb.rpc("attempt_review", { p_quiz: id });
  if (error) return toast(error.message);
  if (!data) return app.innerHTML = `<div class="acc"><p class="mute">The answers of your last attempt were not saved (it was given before this feature). Your next attempt will be saved.</p><button class="out" onclick="play('${id}')">Back</button></div>`;
  const right = data.filter(x => x.mine === x.correct).length, wrong = data.filter(x => x.mine != null && x.mine !== x.correct).length;
  app.innerHTML = `<div class="acc"><h2>Your last attempt</h2><p class="mute">Right ${right} - Wrong ${wrong} - Skipped ${data.length - right - wrong}</p></div>${reviewHTML(data, true)}<div class="qn"><button class="out" onclick="play('${id}')">Back to quiz</button></div>`;
}
/* ---- admin: categories (empty ones simply do not exist), rename fixes a spelling everywhere ---- */
let CATV = {};
async function catAdmin() {
  const { data: zq } = await sb.from("quizzes").select("category"), m = new Map();
  CATV = {};
  const add = (c, k) => { const key = k1(c); if (!key) return; if (!m.has(key)) m.set(key, { name: String(c).trim(), p: 0, q: 0 }); m.get(key)[k]++; (CATV[key] = CATV[key] || new Set()).add(c); };
  PS.forEach(p => add(p.category, "p")); (zq || []).forEach(z => add(z.category, "q"));
  app.insertAdjacentHTML("beforeend", `<h2 class="ph">Categories</h2><div class="list">${[...m.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, v]) => `<div class="item"><div><b>${esc(v.name)}</b><p class="mute">${v.p} PDFs - ${v.q} quizzes</p></div><div class="acts"><button data-k="${esc(k)}" onclick="catRename(this.dataset.k)">Rename</button></div></div>`).join("") || '<div class="item mute">No categories yet.</div>'}</div>`);
}
async function catRename(key) {
  const old = [...(CATV[key] || [])][0] || key, n = prompt('New name for the category "' + old + '"', old);
  if (!n || !n.trim() || n.trim() === old) return;
  const list = [...CATV[key]], a = await sb.from("products").update({ category: n.trim() }).in("category", list), b = await sb.from("quizzes").update({ category: n.trim() }).in("category", list);
  if (a.error || b.error) return toast((a.error || b.error).message);
  toast("Category renamed"); await loadProducts(); admin();
}

/* ---- start a quiz straight from a bar or a leaderboard (no extra tap on the quiz page) ---- */
let AUTO = null;
const quickStart = id => { AUTO = id; if (location.hash === "#q/" + id) play(id); else location.hash = "#q/" + id; };
const hotRow = z => {
  const live = z.mode === "live", sub = live ? liveSt(z) : z.expires_at ? "Ends " + new Date(z.expires_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
  return `<div class="citem hot hotrow"><span class="hl ${live ? "lv" : ""}">${live ? "LIVE" : z.period.toUpperCase()}</span><a class="cmeta" href="#q/${z.id}"><b>${esc(z.title)}</b><small class="mute">${esc(sub)}</small></a><button class="pri sm" onclick="location.hash='#q/${z.id}'">Open</button></div>`;
};
const _play11 = play;
play = async function (id) {
  await _play11(id);
  if (AUTO !== id) return; AUTO = null;
  const btn = document.querySelector(".acc .pri");
  if (btn && /^(Start|Re-attempt|Open live room)/.test(btn.textContent) && !document.querySelector(".acc p.mute")) startQ();
};

/* ---- keep the scroll position when something is tapped and the list is redrawn ---- */
document.addEventListener("click", e => {
  if (!e.target.closest?.(".chip")) return;
  const y = scrollY, rows = [...document.querySelectorAll(".chips, .hs")].map(r => r.scrollLeft);
  [0, 80].forEach(t => setTimeout(() => { document.querySelectorAll(".chips, .hs").forEach((r, i) => { if (rows[i] != null) r.scrollLeft = rows[i]; }); scrollTo(0, y); }, t));
}, true);
/* quiz screen: the number strip keeps where you scrolled; moving to another question centres it; picking an answer stays on the same spot */
const _dq11 = drawQ; let lastQi = -1;
drawQ = function () {
  const old = document.querySelector(".strip"), sl = old ? old.scrollLeft : 0, y = scrollY, same = Q && Q.i === lastQi;
  _dq11();
  const st = document.querySelector(".strip"); lastQi = Q ? Q.i : -1;
  if (!st) return;
  if (same) { st.scrollLeft = sl; scrollTo(0, y); }
  else { const nb = st.querySelector(".nb.c"); if (nb) st.scrollLeft = nb.offsetLeft - st.clientWidth / 2 + nb.clientWidth / 2; }
};

let CK = 0, CY = 0;
const topNow = () => { CK = 0; scrollTo(0, 0); };
addEventListener("click", () => { CK = Date.now(); CY = scrollY; }, true);
new MutationObserver(() => { if (CK && Date.now() - CK < 2500 && scrollY < CY - 40) scrollTo(0, CY); }).observe(app, { childList: true });
const _rt = route; route = function () { CK = 0; _rt(); };
const _bq = beginQ; beginQ = function (z, qs) { topNow(); return _bq(z, qs); };
const _fn2 = finish; finish = async function () { topNow(); return _fn2(); };
const _vl = viewLast; viewLast = function (id) { topNow(); return _vl(id); };
const _dq12 = drawQ; let lastQo = null;
drawQ = function () { const same = Q === lastQo && Q.i === lastQi2; _dq12(); lastQo = Q; lastQi2 = Q ? Q.i : -1; if (!same) topNow(); };
let lastQi2 = -1;

/* ---- switching tabs fast: a slow page must not draw itself over the page you are on now ---- */
for (const n of ["quizHome", "freePage", "library", "coursePage", "play", "admin", "readPdf", "viewLast"]) {
  const f = window[n];
  window[n] = async function (...a) {
    const h = location.hash, r = await f.apply(this, a);
    if (location.hash !== h) route();            // you went somewhere else while this was loading: show that page again
    return r;
  };
}
