/* ExamEdge part 2/3 */
/* ---------- router ---------- */
function dock() {
  const v = view(), it = [["home", "Home", "home"], ["free", "Free", "free"], ["quiz", "Quiz", "quiz"], ["library", "Library", "lib"], ...(isAdmin() ? [["admin", "Admin", "shield"]] : []), ["account", user ? "Account" : "Login", "user"]];
  $("#dock").innerHTML = it.map(([h, l, i]) => `<a href="#${h}" class="${v === h || (h === "account" && v === "login") ? "on" : ""}">${ic(i)}<span>${l}</span></a>`).join("");
}
function route() {
  const h = location.hash.slice(1) || "home";
  let v = h.startsWith("p/") ? "detail" : h.startsWith("q/") ? "play" : h;
  if (!["home", "free", "library", "account", "admin", "login", "quiz", "reset"].includes(v) && v !== "detail" && v !== "play") v = "home";
  document.body.dataset.v = v; dock(); scrollTo(0, 0);
  if (v === "detail") detail(h.slice(2));
  else if (v === "play") play(h.slice(2));
  else ({ home: () => home(0), free: () => home(1), library, account, admin, login: loginPage, quiz: quizHome, reset: resetPage }[v])();
}
/* ===== v4: email code, forgot password ===== */
let ce = "";
const lmGo = m => { lm = m; ce = ""; loginPage(); };
loginPage = function () {
  if (user) return location.hash = "#home";
  const up = lm === "up", code = lm === "code", fg = lm === "forgot";
  const T = up ? "Create your account" : code ? "Login with email code" : fg ? "Reset password" : "Welcome back";
  let b;
  if (code && ce) b = `<form class="gf" onsubmit="codeVerify(event)"><label>Enter the code sent to ${esc(ce)}<input name="token" inputmode="numeric" autocomplete="one-time-code" required></label><button class="pri">Verify and login</button></form>`;
  else if (code || fg) b = `<form class="gf" onsubmit="${code ? "codeSend" : "forgotSend"}(event)"><label>Email<input name="email" type="email" required></label><button class="pri">${code ? "Send code" : "Send reset link"}</button></form>`;
  else b = `<button class="g" onclick="google()"><span class="gl">G</span> Continue with Google</button><div class="or">or use email</div>
  <form class="gf" onsubmit="emailAuth(event)"><label>Email<input name="email" type="email" required autocomplete="email"></label>
  <label>Password<input name="password" type="password" minlength="6" required autocomplete="${up ? "new-password" : "current-password"}"></label>
  ${up ? "" : `<button type="button" class="lnk r" onclick="lmGo('forgot')">Forgot password?</button>`}<button class="pri">${up ? "Sign up" : "Login"}</button></form>
  <button class="lnk" onclick="lmGo('code')">Login with email code</button>`;
  app.innerHTML = `<div class="auth"><div class="acard"><div class="alogo">${esc(CFG.STORE)}</div><h1>${T}</h1>${b}
  <p class="sw">${lm === "in" ? `New here? <button class="lnk" onclick="lmGo('up')">Create account</button>` : `<button class="lnk" onclick="lmGo('in')">Back to login</button>`}</p><a class="sw" href="#home">Continue browsing</a></div></div>`;
};
async function codeSend(e) { e.preventDefault(); const em = e.target.elements.email.value.trim(); const { error } = await sb.auth.signInWithOtp({ email: em }); if (error) return toast(error.message); ce = em; toast("Code sent. Check your email."); loginPage(); }
async function codeVerify(e) { e.preventDefault(); const { error } = await sb.auth.verifyOtp({ email: ce, token: e.target.elements.token.value.trim(), type: "email" }); if (error) toast(error.message); }
async function forgotSend(e) { e.preventDefault(); const { error } = await sb.auth.resetPasswordForEmail(e.target.elements.email.value.trim(), { redirectTo: location.origin + location.pathname }); toast(error ? error.message : "Reset link sent. Check your email."); }
function resetPage() { app.innerHTML = `<div class="auth"><div class="acard"><h1>Set new password</h1><form class="gf" onsubmit="setPw(event)"><label>New password<input name="pw" type="password" minlength="6" required></label><button class="pri">Save password</button></form></div></div>`; }
async function setPw(e) { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.elements.pw.value }); if (error) return toast(error.message); toast("Password updated"); location.hash = "#home"; }

/* ===== v5: quiz (test / practice / live), selling, account ===== */
let Q = null, LV = null, OWNQ = new Set(), QL = [];
loadOwn = async function () {
  OWN = new Set(); OWNQ = new Set(); if (!user) return;
  const { data } = await sb.from("orders").select("product_id,quiz_id").eq("status", "paid").eq("user_id", user.id);
  (data || []).forEach(o => { if (o.product_id) OWN.add(o.product_id); if (o.quiz_id) OWNQ.add(o.quiz_id); });
};
const f2 = x => String(+(+x).toFixed(2));
const mmss = l => Math.floor(l / 60) + ":" + String(l % 60).padStart(2, "0");
const hms = l => Math.floor(l / 3600) + ":" + String(Math.floor(l % 3600 / 60)).padStart(2, "0") + ":" + String(l % 60).padStart(2, "0");
const L = "ABCD";
function stopAll() { if (Q) clearInterval(Q.tm); if (LV) { clearInterval(LV.pl); clearInterval(LV.tm); } Q = null; LV = null; }
function ask(t, m, ok, fn) {
  const d = document.createElement("div"); d.className = "mdl";
  d.innerHTML = `<div class="mbox"><h2>${esc(t)}</h2><p class="mute">${m}</p><div class="qn"><button class="out" id="mno">Cancel</button><button class="pri" id="myes">${esc(ok)}</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("#mno").onclick = () => d.remove();
  d.querySelector("#myes").onclick = () => { d.remove(); fn(); };
}
const askLogout = () => ask("Logout?", "You are logged in as <b>" + esc(user.email) + "</b>. Are you sure you want to logout?", "Logout", logout);

/* ---- account ---- */
account = function () {
  if (!user) return needLogin("#account");
  const m = user.user_metadata || {}, nm = m.full_name || m.name || "", pv = user.app_metadata?.provider || "email";
  app.innerHTML = `<div class="acc"><div class="av">${esc((nm || user.email)[0].toUpperCase())}</div><b>${esc(nm || "Add your name")}</b><p class="mute">${esc(user.email)}</p></div>
  <div class="stats"><div class="stat"><b>${OWN.size + OWNQ.size}</b>Purchases</div><div class="stat"><b>${new Date(user.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</b>Member since</div><div class="stat"><b>${pv === "google" ? "Google" : "Email"}</b>Login</div></div>
  <h2 class="ph">Profile</h2><form class="f" onsubmit="saveName(event)"><label>Full name<input name="nm" value="${esc(nm)}" required maxlength="40" placeholder="Your name"></label><label>Email<input value="${esc(user.email)}" disabled></label><button class="pri">Save changes</button></form>
  <div class="acc">${isAdmin() ? `<a class="pri btn" href="#admin">Open admin panel</a>` : ""}<button class="out" onclick="askLogout()">Logout</button></div>`;
};
async function saveName(e) {
  e.preventDefault();
  const { data, error } = await sb.auth.updateUser({ data: { full_name: e.target.elements.nm.value.trim() } });
  if (error) return toast(error.message);
  user = data.user; toast("Saved"); account();
}

/* ---- quiz list ---- */
const board = b => `<div class="list">${(b || []).map((r, i) => `<div class="item"><span>${i + 1}. <b>${esc(r.display_name)}</b></span><span>${r.points != null ? f2(r.points) + " pts" : f2(r.score) + (r.total != null ? "/" + f2(r.total) : "") + (r.answered != null ? " - " + r.correct + "/" + r.answered + " correct" : "") + (r.secs != null ? " - " + r.secs + "s" : "")}</span></div>`).join("") || '<div class="item mute">No scores yet.</div>'}</div>`;
const badge = z => `<i class="bd ${z.mode}">${z.mode === "live" ? "LIVE" : z.mode === "practice" ? "PRACTICE" : "TEST"}</i>`;
const locked = z => z.price > 0 && !OWNQ.has(z.id) && !isAdmin();
const qItem = z => `<div class="item"><div>${badge(z)} <b>${esc(z.title)}</b><p class="mute">${esc(z.category)} - ${z.qcount} questions - ${z.mode === "live" && z.starts_at ? new Date(z.starts_at).toLocaleString() : z.mode === "test" ? z.minutes + " min" : "no timer"}${+z.neg ? " - negative " + f2(z.neg) : ""} - ${z.price > 0 ? "\u20B9" + z.price : "FREE"}</p></div><button class="pri sm" onclick="openQ('${z.id}')">${locked(z) ? "Buy" : z.mode === "live" ? "Join" : "Start"}</button></div>`;
async function quizHome() {
  app.innerHTML = `<h2 class="ph">Quiz</h2><div id="qd"></div><h2 class="ph">All quizzes</h2><div id="ql"></div><h2 class="ph">Top scorers</h2><div id="ob"></div>`;
  const [a, b] = await Promise.all([sb.from("quizzes").select("*").eq("active", true).order("created_at", { ascending: false }), sb.from("overall_board").select("*").order("points", { ascending: false }).limit(10)]);
  QL = a.data || []; const d = QL.filter(z => z.daily);
  $("#qd").innerHTML = d.length ? `<div class="list">${d.map(qItem).join("")}</div>` : "";
  if (!d.length) $("#qd").previousElementSibling.remove();
  $("#ql").innerHTML = `<div class="list">${QL.map(qItem).join("") || '<div class="item mute">No quizzes yet.</div>'}</div>`;
  $("#ob").innerHTML = board(b.data);
}
function openQ(id) {
  if (!user) return needLogin("#q/" + id);
  const z = QL.find(x => x.id === id);
  if (z && locked(z)) return buyQuiz(id);
  location.hash = "#q/" + id;
}
async function buyQuiz(id) {
  const { data, error } = await sb.functions.invoke("razorpay", { body: { action: "create", quiz_id: id } });
  if (error || data?.error) return toast(data?.error || "Could not start payment. Try again.");
  if (!window.Razorpay) await loadJS(["https://checkout.razorpay.com/v1/checkout.js"]).catch(() => 0);
  if (!window.Razorpay) return toast("Payment window could not load.");
  new Razorpay({
    key: data.key, amount: data.amount, currency: "INR", name: CFG.STORE, description: data.name, order_id: data.order_id,
    prefill: { email: user.email }, theme: { color: "#4f46e5" },
    handler: async r => {
      const v = await sb.functions.invoke("razorpay", { body: { action: "verify", order_id: r.razorpay_order_id, payment_id: r.razorpay_payment_id, signature: r.razorpay_signature } });
      if (v.data?.ok) { await loadOwn(); toast("Payment successful"); location.hash = "#q/" + id; } else toast("Payment could not be verified. Contact support.");
    }
  }).open();
  }
