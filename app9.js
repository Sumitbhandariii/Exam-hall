/* Exam's Target part 10: one leaderboard per quiz, practice best score, course page filters */
const k1 = s => String(s || "").trim().toLowerCase();
const uniqCats = a => { const m = new Map(); a.forEach(c => { if (!m.has(k1(c))) m.set(k1(c), c); }); return [...m.values()]; };
const rowsOf = (data, key) => { const o = {}; (data || []).forEach(r => (o[r[key]] = o[r[key]] || []).push(r)); return o; };

const dur = s => { s = Math.max(0, Math.round(+s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + "h " + m + "m" : m ? m + "m " + (s % 60) + "s" : s + "s"; };
const scoreCell = r => {
  const d = []; if (r.correct != null) d.push(r.correct + " right", (r.wrong != null ? r.wrong : r.answered != null ? r.answered - r.correct : 0) + " wrong");
  if (r.secs != null) d.push(dur(r.secs));
  return `<span class="sc"><b>${r.points != null ? f2(r.points) + " pts" : f2(r.score) + (r.total != null ? "/" + f2(r.total) : "")}</b>${d.length ? `<small>${d.join(" - ")}</small>` : ""}</span>`;
};
/* ---- leaderboard of ONE quiz: top 3, my rank, view all ---- */
const lbHTML = (z, rows, me) => {
  const n = rows[0]?.n || 0;
  if (!rows.length) return `<div class="lb"><p class="mute">No scores yet. Be the first!</p></div>`;
  return `<div class="lb"><div class="lbh"><b>Leaderboard</b><button class="lnk" onclick="lbAll('${z.id}',this)">View all (${n})</button></div>${board(rows)}
  ${me && me.rank > 3 ? `<div class="list" style="margin-top:8px"><div class="item me"><span>Your rank #${me.rank} of ${n}</span>${scoreCell(me)}</div></div>` : ""}<div class="lball" hidden></div></div>`;
};
async function lbAll(id, btn) {
  const box = btn.closest(".lb").querySelector(".lball");
  if (!btn.dataset.t) btn.dataset.t = btn.textContent;
  if (!box.hidden) { box.hidden = true; btn.textContent = btn.dataset.t; return; }
  box.hidden = false; box.innerHTML = '<p class="mute">Loading...</p>'; btn.textContent = "Hide";
  const { data } = await sb.from("quiz_board").select("*").eq("quiz_id", id).order("score", { ascending: false }).order("secs").limit(200);
  box.innerHTML = `<div class="list" style="margin-top:8px">${(data || []).map((r, i) => `<div class="item"><span class="bl">${av(r.avatar_url, r.display_name)}${i + 1}. <b>${esc(r.display_name)}</b></span>${scoreCell(r)}</div>`).join("")}</div>`;
}

/* ---- quiz tab ---- */
let QX = { top: {}, me: {}, pr: {} };
const bestLine = z => { const p = QX.pr[z.id]; return `<div class="lb"><p class="mute">${p ? `Your best score: <b>${f2(p.best)}/${f2(p.total)}</b> (${p.tries} ${p.tries === 1 ? "try" : "tries"})` : "You have not tried this practice yet."}</p></div>`; };
const qCard = z => `<div class="qcard">${qRow(z)}${z.mode === "test" ? lbHTML(z, QX.top[z.id] || [], QX.me[z.id]) : z.mode === "practice" && user ? bestLine(z) : ""}</div>`;
async function quizHome(keep) {
  if (!keep) {
    qf = { c: "All", p: "all" }; app.innerHTML = '<h2 class="ph">Quiz</h2><p class="mute">Loading...</p>'; await loadQuizzes();
    const ids = QL.filter(z => z.mode === "test").map(z => z.id);
    const [t3, rk, pr] = await Promise.all([ids.length ? sb.from("quiz_top3").select("*").in("quiz_id", ids).order("rk") : { data: [] }, user ? sb.rpc("my_ranks") : { data: [] }, user ? sb.from("practice_scores").select("quiz_id,best,total,tries").eq("user_id", user.id) : { data: [] }]);
    QX = { top: rowsOf(t3.data, "quiz_id"), me: {}, pr: {} };
    (rk.data || []).forEach(r => QX.me[r.quiz_id] = r); (pr.data || []).forEach(r => QX.pr[r.quiz_id] = r);
  }
  const live = QL.filter(z => z.mode === "live"), rest = QL.filter(z => z.mode !== "live"), daily = rest.filter(z => z.period === "daily").slice(0, 2), wm = rest.filter(z => (z.period === "weekly" || z.period === "monthly") && !z.course_id), top = new Set([...daily, ...wm].map(z => z.id));
  const pf = z => qf.p === "all" || (qf.p === "free") === (z.price <= 0 && !z.course_id), cats = ["All", ...uniqCats(rest.filter(z => !top.has(z.id) && pf(z)).map(z => z.category))];
  if (qf.c !== "All" && !cats.some(c => k1(c) === k1(qf.c))) qf.c = "All";
  const list = rest.filter(z => !top.has(z.id) && (qf.c === "All" || k1(z.category) === k1(qf.c)) && (qf.p === "all" || (qf.p === "free") === (z.price <= 0 && !z.course_id)));
  app.innerHTML = `<h2 class="ph">Quiz</h2>${daily.length ? `<h2 class="ph">Daily quiz</h2>${daily.map(qCard).join("")}` : ""}
  ${wm.length ? `<h2 class="ph">Weekly and monthly quizzes</h2><div>${wm.map(z => `<div class="qcard">${hotRow(z)}${lbHTML(z, QX.top[z.id] || [], QX.me[z.id])}</div>`).join("")}</div>` : ""}
  ${live.length ? `<h2 class="ph">Live quizzes</h2><div class="list">${live.map(qRow).join("")}</div>` : ""}${adBox()}
  <h2 class="ph">All quizzes</h2>${chipRow([["all", "All"], ["free", "Free"], ["paid", "Paid"]], qf.p, "setQP")}${chipRow(cats.map(c => [c, c]), qf.c, "setQC")}
  ${list.map(qCard).join("") || '<div class="list"><div class="item mute">No quizzes here.</div></div>'}`;
}

/* ---- quiz page: rules, leaderboard of this quiz (or my best for practice), start ---- */
async function play(id) {
  stopAll(); app.innerHTML = '<p class="mute">Loading...</p>';
  const { data: z } = await sb.from("quizzes").select("*").eq("id", id).single();
  if (!z || (!alive(z) && !isAdmin() && !OWNQ.has(id))) return app.innerHTML = '<p class="mute">Quiz not found or expired.</p>';
  QI = z; const lv = z.mode === "live", pr = z.mode === "practice";
  const [bd, mine, rk, ps] = await Promise.all([
    pr ? { data: [] } : lv ? sb.from("live_board").select("*").eq("quiz_id", id).order("score", { ascending: false }).order("ms").limit(3) : sb.from("quiz_top3").select("*").eq("quiz_id", id).order("rk"),
    user && !pr ? sb.from("attempts").select("score,total").eq("quiz_id", id).eq("status", "done").order("created_at").limit(1) : { data: [] },
    user && z.mode === "test" ? sb.rpc("my_ranks") : { data: [] },
    user && pr ? sb.from("practice_scores").select("best,total,tries").eq("quiz_id", id).eq("user_id", user.id).maybeSingle() : { data: null }]);
  const m = mine.data?.[0], me = (rk.data || []).find(x => x.quiz_id === id), p = ps.data;
  const chk = user ? (await sb.rpc("attempt_check", { p_quiz: id })).data : null;
  const st = user ? (await sb.rpc("attempt_stats", { p_quiz: id })).data : null;
  const act = z.course_id && locked(z) ? `<p class="mute">This quiz is part of a course.</p><button class="pri" onclick="location.hash='#course/${z.course_id}'">View course</button>`
    : locked(z) ? `<button class="pri" onclick="${user ? `buyQuiz('${id}')` : `needLogin('#q/${id}')`}">Buy for \u20B9${z.price}</button>`
    : chk ? `<p class="mute">${m ? "Your score: <b>" + f2(m.score) + "/" + f2(m.total) + "</b>. " : ""}${esc(chk)}</p>${/pass/i.test(chk) ? `<button class="pri" onclick="passPopup('${z.course_id || ""}')">Get a pass to re-attempt</button>` : ""}`
    : `<button class="pri" onclick="startQ()">${lv ? "Open live room" : (m || (pr && st && st.used)) ? "Re-attempt" : pr ? "Start practice" : "Start quiz"}</button>`;
  const sec = pr ? `<h2 class="ph">Your best score</h2><div class="lb"><p class="mute">${p ? `<b>${f2(p.best)}/${f2(p.total)}</b> (${p.tries} ${p.tries === 1 ? "try" : "tries"})` : user ? "You have not tried this practice yet." : "Login to save your best score."}</p></div>` : `<h2 class="ph">Leaderboard</h2>${lv ? board(bd.data) : lbHTML(z, bd.data, me)}`;
  app.innerHTML = `<div class="qh"><span>${badge(z)} ${pb(z)}</span><span class="mute">${esc(z.category)}${z.pyq ? " - PYQ" : ""}</span></div><h1 class="t">${esc(z.title)}</h1>${z.description ? `<p class="desc">${esc(z.description)}</p>` : ""}
  <ul class="feat"><li>${z.qcount} questions${z.mode === "test" ? ", " + z.minutes + " minutes" : lv ? ", " + z.q_secs + " seconds each" : ", instant answer after each question"}</li>
  <li>${f2(z.marks)} mark per correct answer${+z.neg ? ", minus " + f2(z.neg) + " per wrong answer" : ", no negative marking"}</li>${lv ? `<li>${liveSt(z)}</li>` : ""}${true ? `<li>${z.reattempt === "none" ? "Re-attempt not allowed" : "Re-attempt: " + (z.reattempt === "pass" ? "pass holders only" : "everyone") + ", up to " + z.max_reattempts + (st && st.used ? " (" + Math.max(0, st.max - Math.max(0, st.used - 1)) + " left)" : "")}</li>` : ""}${z.expires_at ? `<li>Available until ${new Date(z.expires_at).toLocaleString()}</li>` : ""}<li>${z.price > 0 ? "\u20B9" + z.price : z.course_id ? "Part of a course" : "Free"}</li></ul>
  <div class="acc">${act}${m && z.mode === "test" ? `<button class="out" onclick="viewLast('${id}')">View your last attempt</button>` : ""}</div>${sec}${adBox()}${isAdmin() ? `<div class="acc"><button class="out" onclick="qDel('${id}')">Delete this quiz</button></div>` : ""}`;
}
/* a test counts as used the moment it starts (so leaving in the middle wastes the attempt) */
async function beginQ(z, qs) {
  stopAll();
  if (z.mode === "test" || z.mode === "practice") {
    const { error } = await sb.rpc(z.mode === "test" ? "start_attempt" : "start_practice", { p_quiz: z.id });
    if (error) return /pass/i.test(error.message) ? passPopup(z.course_id || "") : toast(error.message);
  }
  Q = { z, qs, i: 0, ans: {}, res: {}, seen: new Set(), flag: new Set(), t0: Date.now(), end: Date.now() + z.minutes * 60000, done: 0, sc: 0, wr: 0 };
  if (z.mode === "test") Q.tm = setInterval(tick, 1000);
  drawQ();
}

/* ---- course page: type + category chips, daily/weekly/live bars on top ---- */
let CF = { t: "all", s: "All" }, CI = null;
const setCT = v => { CF.t = v; drawCI(); }, setCS = v => { CF.s = v; drawCI(); };
const hotOf = i => i.k === "q" && (i.z.period !== "normal" || i.z.mode === "live");
const rowItem = i => {
  const p = i.k === "p" ? PS.find(x => x.id === i.id) : null, z = i.z, tg = i.k === "p" ? "PDF" : z.mode === "live" ? "LIVE" : z.mode === "practice" ? "QUIZ" : "TEST";
  return `<a class="citem" href="#${i.k === "p" ? "p" : "q"}/${i.id}"><span class="cth ${p ? "" : "qt"}">${p ? img(p) : tg}</span><span class="cmeta"><i class="bd ${z ? z.mode : ""}">${tg}</i><b>${esc(i.t)}</b><small class="mute">${CI.open ? "Open" : "Locked"}</small></span></a>`;
};
const hotBar = i => {
  const z = i.z, live = z.mode === "live";
  const sub = live ? liveSt(z) : z.expires_at ? "Ends " + new Date(z.expires_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
  return `<a class="citem hot" href="#q/${i.id}"><span class="hl ${live ? "lv" : ""}">${live ? "LIVE" : z.period.toUpperCase()}</span><span class="cmeta"><b>${esc(i.t)}</b><small class="mute">${esc(sub)}</small></span><span class="go">${CI.open ? "Open" : "Locked"}</span></a>`;
};
function drawCI() {
  const items = CI.items, it = items.filter(i => CF.t === "all" || (CF.t === "pyq" ? i.pyq : CF.t === "pdf" ? i.k === "p" : i.k === "q"));
  const secs = uniqCats(it.map(i => i.s || "General"));
  if (CF.s !== "All" && !secs.some(s => k1(s) === k1(CF.s))) CF.s = "All";
  const l = it.filter(i => CF.s === "All" || k1(i.s || "General") === k1(CF.s)), groups = new Map();
  l.forEach(i => { const key = k1(i.s || "General"); if (!groups.has(key)) groups.set(key, { name: i.s || "General", l: [] }); groups.get(key).l.push(i); });
  const cnt = s => it.filter(i => k1(i.s || "General") === k1(s)).length;
  $("#ci").innerHTML = chipRow([["all", `All (${items.length})`], ["pdf", "PDFs"], ["quiz", "Quizzes"], ["pyq", "PYQ"]], CF.t, "setCT")
    + chipRow([["All", "All"], ...secs.map(s => [s, `${s} (${cnt(s)})`])], CF.s, "setCS")
    + ([...groups.values()].map(g => { const hot = g.l.filter(hotOf), rest = g.l.filter(i => !hotOf(i)); return `<h3 class="sech">${esc(g.name)}</h3>${hot.length ? `<div class="hots">${hot.map(hotBar).join("")}</div>` : ""}<div class="citems">${rest.map(rowItem).join("")}</div>`; }).join("") || '<p class="mute">Nothing here yet.</p>');
}
async function coursePage(id) {
  const c = COURSES.find(x => x.id === id); if (!c) return app.innerHTML = '<p class="mute">Course not found.</p>';
  app.innerHTML = '<p class="mute">Loading...</p>';
  const zr = await sb.from("quizzes").select("*").eq("course_id", id).eq("active", true);
  const feat = (zr.data || []).filter(z => z.featured && z.mode === "test" && alive(z));
  const [t3, rk] = await Promise.all([feat.length ? sb.from("quiz_top3").select("*").in("quiz_id", feat.map(z => z.id)).order("rk") : { data: [] }, user && feat.length ? sb.rpc("my_ranks") : { data: [] }]);
  const top = rowsOf(t3.data, "quiz_id"), me = {}; (rk.data || []).forEach(r => me[r.quiz_id] = r);
  const m = memOf(id), open = m || isAdmin() || c.price === 0;
  const items = [...PS.filter(p => p.course_id === id && p.active).map(p => ({ k: "p", t: p.name, s: p.section, id: p.id, pyq: p.pyq })), ...(zr.data || []).filter(alive).map(z => ({ k: "q", t: z.title, s: z.section, id: z.id, z, pyq: z.pyq }))];
  CI = { items, open }; CF = { t: "all", s: "All" };
  app.innerHTML = `${c.cover_url ? `<img class="cimg" src="${esc(c.cover_url)}" alt="">` : ""}<div class="hero"><h1>${esc(c.title)}</h1><p>${c.days ? c.days + " days access" : "Lifetime access"}</p></div>
  <div class="pl big">${cprice(c)}</div>${m ? `<p class="own">Active - ${till(m)} - ${daysLeft(m)}</p>` : ""}${c.description ? `<p class="desc">${esc(c.description)}</p>` : ""}
  <ul class="feat">${(c.perks || []).map(x => `<li>${esc(x)}</li>`).join("")}</ul>
  <div class="qn">${c.price === 0 ? '<p class="mute">Free course: open to everyone. No ads-free or re-attempt benefits (those come with a paid course).</p>' : m ? `<button class="pri" onclick="payItems([{k:'c',id:'${id}'}])">Extend for ${rs(c.price)}</button>` : `${cartBtn("c", id)}<button class="pri" onclick="payItems([{k:'c',id:'${id}'}])">Buy now</button>`}</div>
  ${feat.map(z => `<h2 class="ph">${z.period !== "normal" ? z.period.charAt(0).toUpperCase() + z.period.slice(1) + " quiz" : "Test"}: ${esc(z.title)}</h2>${lbHTML(z, top[z.id] || [], me[z.id])}<div class="qn"><button class="pri" onclick="quickStart('${z.id}')">Take this test</button></div>`).join("")}
  <h2 class="ph">Inside this course</h2><div id="ci"></div>${adBox()}`;
  drawCI();
}
