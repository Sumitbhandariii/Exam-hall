/* Exam's Target part 8: profile, avatars, back guard, fast live quiz */
const av = (u, n) => u ? `<img class="ava" src="${esc(u)}" alt="">` : `<i class="ava">${esc(((n || "?").trim()[0] || "?").toUpperCase())}</i>`;
const foot = () => `<div class="foot"><a href="privacy.html">Privacy Policy</a> - <a href="terms.html">Terms</a> - <a href="refund.html">Refund Policy</a> - <a href="mailto:support@examstarget.com">Contact us</a><p>support@examstarget.com</p></div>`;

/* ---- account: photo, name with pencil ---- */
let nameEdit = false;
account = function () {
  if (!user) return needLogin("#account");
  const m = user.user_metadata || {}, nm = PROF?.display_name || m.full_name || m.name || "", ph = PROF?.avatar_url || m.avatar_url || m.picture || "", pv = user.app_metadata?.provider || "email";
  const act = MEM.filter(x => new Date(x.expires_at) > new Date());
  app.innerHTML = `<div class="prof"><label class="avl">${av(ph, nm || user.email)}<span class="cam">+</span><input type="file" accept="image/*" hidden onchange="pickAvatar(this.files[0])"></label>
  ${nameEdit ? `<form class="nf" onsubmit="saveName(event)"><input name="nm" value="${esc(nm)}" required maxlength="40" placeholder="Your name"><button class="pri sm">Save</button><button type="button" class="out sm" onclick="nameEdit=false;account()">Cancel</button></form>` : `<div class="nr"><b>${esc(nm || "Add your name")}</b><button class="pen" aria-label="Edit name" onclick="nameEdit=true;account()">&#9998;</button></div>`}
  <p class="mute">${esc(user.email)}</p><p class="mute sm2">This name and photo appear on leaderboards.</p></div>
  <div class="stats"><div class="stat"><b>${OWN.size + OWNQ.size}</b>Purchases</div><div class="stat"><b>${act.length}</b>Active passes</div><div class="stat"><b>${pv === "google" ? "Google" : "Email"}</b>Login</div></div>
  ${act.length ? `<h2 class="ph">Active passes</h2><div class="pcs">${act.map(x => { const c = COURSES.find(c => c.id === x.course_id); return c ? passCard(x, c) : ""; }).join("")}</div>` : ""}
  <div class="acc">${isAdmin() ? `<a class="pri btn" href="#admin">Open admin panel</a>` : ""}<button class="out" onclick="askLogout()">Logout</button></div>${foot()}`;
};
async function saveName(e) {
  e.preventDefault(); const n = e.target.elements.nm.value.trim();
  const [a, b] = await Promise.all([sb.from("profiles").upsert({ user_id: user.id, display_name: n }), sb.auth.updateUser({ data: { full_name: n } })]);
  const er = a.error || b.error; if (er) return toast(er.message);
  if (b.data?.user) user = b.data.user; PROF = { ...(PROF || {}), display_name: n }; nameEdit = false; toast("Name saved"); account();
}
async function pickAvatar(f) {
  if (!f) return; toast("Uploading photo...");
  try {
    const bm = await createImageBitmap(f), s = Math.min(bm.width, bm.height), cv = document.createElement("canvas"); cv.width = cv.height = 256;
    cv.getContext("2d").drawImage(bm, (bm.width - s) / 2, (bm.height - s) / 2, s, s, 0, 0, 256, 256);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.8)), path = user.id + "/avatar.jpg";
    const { error } = await sb.storage.from("avatars").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
    if (error) throw error;
    const url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl + "?t=" + Date.now();
    const r = await sb.from("profiles").upsert({ user_id: user.id, avatar_url: url }); if (r.error) throw r.error;
    PROF = { ...(PROF || {}), avatar_url: url }; toast("Photo updated"); account();
  } catch (x) { toast(x.message); }
}

/* ---- leaving a running test asks first (the attempt would be wasted) ---- */
let QH = "";
const busyQ = () => (Q && !Q.done) || (LV && LV.st && LV.st.status === "live");
const _r7 = route;
route = function () {
  const to = location.hash;
  if (busyQ() && view() === "play" && !to.startsWith("#q/")) {
    history.pushState(null, "", QH || "#quiz");
    const msg = Q ? (Q.z.mode === "test" ? "If you go back now, this attempt will be wasted and counted as used." : "If you go back now, your progress in this practice will be lost.") : "The live quiz keeps running. You will miss the questions while you are away.";
    return ask("Leave this quiz?", msg, "Leave quiz", () => { if (Q) Q.done = 1; stopAll(); location.hash = to; });
  }
  if (to.startsWith("#q/")) QH = to;
  _r7();
};
addEventListener("beforeunload", e => { if (busyQ()) { e.preventDefault(); e.returnValue = ""; } });

/* ---- live quiz: no constant polling. Ask the server only when something changes ---- */
function liveRoom(z) {
  stopAll(); LV = { z, id: z.id, st: null, sig: "", at: Date.now() };
  LV.tm = setInterval(liveTick, 1000); poll();
}
async function poll() {
  const lv = LV; if (!lv || view() !== "play") return stopAll();
  clearTimeout(lv.nx);
  const { data, error } = await sb.rpc("live_state", { p_quiz: lv.id });
  if (LV !== lv) return;
  if (error) { toast(error.message); lv.nx = setTimeout(poll, 5000); return; }
  lv.st = data; lv.at = Date.now();
  if (data.status === "finished") { stopAll(); return drawFinal(lv); }
  const sig = JSON.stringify([data.status, data.idx, data.phase, data.mine, data.feed?.length, data.counts]);
  if (sig !== lv.sig) { lv.sig = sig; drawLive(); }
  const secs = data.status === "waiting" ? Math.min(data.starts_in, 30) : data.rem;
  const feed = data.status === "live" && data.phase === "answer" && data.mine != null;      // after you answered: refresh the answers list every 5s
  lv.nx = setTimeout(poll, (feed ? Math.min(secs, 5) : secs) * 1000 + 150 + Math.random() * 800);
}
async function drawFinal(lv) {
  const id = lv.id;
  const [a, c, rv, ck] = await Promise.all([sb.from("live_board").select("*").eq("quiz_id", id).order("score", { ascending: false }).order("ms").limit(20), sb.from("live_board").select("*", { count: "exact", head: true }).eq("quiz_id", id), sb.rpc("live_review", { p_quiz: id }), user ? sb.rpc("attempt_check", { p_quiz: id }) : { data: "Please login first" }]);
  const r = rv.data || {}, chk = ck.data, did = r.played || r.attempted;
  const cta = chk == null ? `<div class="acc"><p class="mute">${did ? "You can re-attempt this quiz." : "You did not play this live quiz. You can attempt it now."}</p><button class="pri" onclick="liveReplay('${id}')">${did ? "Re-attempt" : "Attempt now"}</button></div>`
    : /pass/i.test(chk) ? `<div class="acc"><p class="mute">${esc(chk)}</p><button class="pri" onclick="passPopup('${lv.z.course_id || ""}')">Get a pass to re-attempt</button></div>` : `<p class="mute">${esc(chk)}</p>`;
  app.innerHTML = `<div class="acc"><i class="bd live">LIVE</i><h2>${esc(lv.z.title)}: final results</h2><p class="mute">${c.count || 0} players took part</p></div>${board(a.data)}
  ${r.items ? `<h2 class="ph">Answers</h2>${reviewHTML(r.items, r.played)}` : ""}${cta}<div class="qn"><a class="out btn" href="#quiz">All quizzes</a></div>${adBox()}`;
}
