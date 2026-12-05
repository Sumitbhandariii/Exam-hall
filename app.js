/* ExamEdge app v5 */
const CFG = {
  STORE: "ExamEdge",
  URL: "https://corlgutxogyqgciyvjri.supabase.co",
  KEY: "sb_publishable_zvygHBs2rj73FJE_kndN4Q__eWFp9gs",
  ADMIN: "sumitingaming@gmail.com"
};
const $ = s => document.querySelector(s), app = $("#app");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast = m => { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(t._x); t._x = setTimeout(() => t.style.display = "none", 3500); };
$("#logo").textContent = CFG.STORE;
const sb = supabase.createClient(CFG.URL, CFG.KEY);
let user = null, PS = [], OWN = new Set(), cat = "All", q = "", editId = null, lm = "in", first = true;
const isAdmin = () => user && user.email === CFG.ADMIN;
const view = () => document.body.dataset.v;

const I = {
  home: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>',
  free: '<rect x="3" y="8" width="18" height="5"/><path d="M12 8v13M5 13v8h14v-8M12 8C9 8 7 7 7 5.5S10 3 12 8c2-5 5-3 5-2.5S15 8 12 8"/>',
  lib: '<path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16"/>',
  quiz: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  shield: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
};
const ic = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[k]}</svg>`;

/* ---------- data ---------- */
async function loadProducts() { const { data } = await sb.from("products").select("*").order("created_at", { ascending: false }); PS = data || []; }
async function loadOwn() {
  OWN = new Set(); if (!user) return;
  const { data } = await sb.from("orders").select("product_id").eq("status", "paid").eq("user_id", user.id);
  OWN = new Set((data || []).map(o => o.product_id));
}
const off = p => !p.is_free && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
const priceHTML = p => p.is_free ? `<span class="free">FREE</span>` : `<span class="pr">\u20B9${p.price}</span>${off(p) ? `<s>\u20B9${p.mrp}</s><span class="off">${off(p)}% off</span>` : ""}`;
const img = p => `<img src="${esc(p.cover_url || "")}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;

/* ---------- auth ---------- */
const google = () => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
const logout = async () => { localStorage.removeItem("next"); location.hash = "#home"; await sb.auth.signOut(); route(); };
function needLogin(next) { localStorage.setItem("next", next); toast("Please login to continue"); location.hash = "#login"; }
async function emailAuth(e) {
  e.preventDefault();
  const E = e.target.elements, b = e.target.querySelector(".pri"); b.disabled = true;
  const cred = { email: E.email.value.trim(), password: E.password.value };
  const { data, error } = lm === "up"
    ? await sb.auth.signUp({ ...cred, options: { emailRedirectTo: location.origin + location.pathname } })
    : await sb.auth.signInWithPassword(cred);
  b.disabled = false;
  if (error) return toast(error.message);
  if (lm === "up" && !data.session) { toast("Account created. Check your email to confirm, or use Login with email code."); lm = "in"; loginPage(); }
}
function loginPage() {
  if (user) return location.hash = "#home";
  const up = lm === "up";
  app.innerHTML = `<div class="auth"><div class="acard"><div class="alogo">${esc(CFG.STORE)}</div>
  <h1>${up ? "Create your account" : "Welcome back"}</h1><p class="mute">Login to buy and download your notes.</p>
  <button class="g" onclick="google()"><span class="gl">G</span> Continue with Google</button>
  <div class="or">or use email</div>
  <form onsubmit="emailAuth(event)" style="display:grid;gap:12px">
    <label>Email<input name="email" type="email" required autocomplete="email"></label>
    <label>Password<input name="password" type="password" minlength="6" required autocomplete="${up ? "new-password" : "current-password"}"></label>
    <button class="pri">${up ? "Sign up" : "Login"}</button></form>
  <p class="sw">${up ? "Already have an account?" : "New here?"} <button class="lnk" onclick="lm='${up ? "in" : "up"}';loginPage()">${up ? "Login" : "Create account"}</button></p>
  <a class="sw" href="#home">Continue browsing</a></div></div>`;
}

/* ---------- store ---------- */
function home(free) {
  const base = PS.filter(p => p.active && (!free || p.is_free));
  const cats = ["All", ...new Set(base.map(p => p.category))];
  if (!cats.includes(cat)) cat = "All";
  app.innerHTML = (free
    ? `<h2 class="ph">Free corner</h2><p class="mute">Free notes and ebooks. Login once and download anytime.</p>`
    : `<div class="hero"><h1>Notes and eBooks for your exams</h1><p>Instant download. Pay once, access forever.</p><a href="#free">Browse free corner</a></div>`) +
    `<div class="chips">${cats.map(c => `<button class="chip ${c === cat ? "on" : ""}" data-c="${esc(c)}" onclick="cat=this.dataset.c;home(${free ? 1 : 0})">${esc(c)}</button>`).join("")}</div><div id="grid" class="grid"></div>`;
  drawGrid();
}
function drawGrid() {
  const free = view() === "free", s = q.trim().toLowerCase();
  const l = PS.filter(p => p.active && (!free || p.is_free) && (cat === "All" || p.category === cat) && (!s || (p.name + p.category).toLowerCase().includes(s)));
  $("#grid").innerHTML = l.map(p => `<a class="card" href="#p/${p.id}"><div class="im">${img(p)}${p.is_free ? '<i class="tag">FREE</i>' : off(p) ? `<i class="tag g">${off(p)}% OFF</i>` : ""}</div>
  <div class="b"><small>${esc(p.category)}</small><h3>${esc(p.name)}</h3><div class="pl">${priceHTML(p)}</div>${OWN.has(p.id) ? '<span class="own">Purchased</span>' : ""}</div></a>`).join("") || `<p class="mute">No products found.</p>`;
}
function detail(id) {
  const p = PS.find(x => x.id === id && (x.active || isAdmin() || OWN.has(x.id)));
  if (!p) return app.innerHTML = `<p class="mute">Product not found.</p>`;
  const own = OWN.has(p.id) || isAdmin(), ext = (p.file_path || "").split(".").pop().toUpperCase();
  const act = own ? `<button class="pri" onclick="dl('${p.id}')">Download</button>`
    : p.is_free ? `<button class="pri" onclick="getFree('${p.id}')">Get free</button>`
    : `<button class="pri" onclick="buy('${p.id}')">Buy now</button>`;
  app.innerHTML = `<div class="dt"><div class="dim">${img(p)}</div><div><small class="mute">${esc(p.category)}</small>
  <h1 class="t">${esc(p.name)}</h1><div class="pl big">${priceHTML(p)}</div>
  <ul class="feat"><li>${p.is_free ? "Free, login required" : "Instant download after payment"}</li><li>File format: ${esc(ext)}</li><li>Saved in My Library, available on every login</li></ul>
  <h2 class="ph">Details</h2><p class="desc">${esc(p.description) || "No description added."}</p></div></div>
  <div class="bar"><div class="pl">${priceHTML(p)}</div>${act}</div>`;
}
async function dl(id) {
  const p = PS.find(x => x.id === id);
  const { data, error } = await sb.storage.from("files").createSignedUrl(p.file_path, 60, { download: true });
  if (error) return toast(error.message);
  location.href = data.signedUrl;
}
function getFree(id) { if (!user) return needLogin("#p/" + id); dl(id); }
async function buy(id) {
  if (!user) return needLogin("#p/" + id);
  const { data, error } = await sb.functions.invoke("razorpay", { body: { action: "create", product_id: id } });
  if (error || data?.error) return toast(data?.error || "Could not start payment. Try again.");
  if (!window.Razorpay) await loadJS(["https://checkout.razorpay.com/v1/checkout.js"]).catch(() => 0);
  if (!window.Razorpay) return toast("Payment window could not load. Check your network and retry.");
  new Razorpay({
    key: data.key, amount: data.amount, currency: "INR", name: CFG.STORE, description: data.name,
    order_id: data.order_id, prefill: { email: user.email }, theme: { color: "#4f46e5" },
    handler: async r => {
      const v = await sb.functions.invoke("razorpay", { body: { action: "verify", order_id: r.razorpay_order_id, payment_id: r.razorpay_payment_id, signature: r.razorpay_signature } });
      if (v.data?.ok) { await loadOwn(); toast("Payment successful"); location.hash = "#library"; }
      else toast("Payment could not be verified. Contact support with your payment ID.");
    }
  }).open();
}
function library() {
  if (!user) return needLogin("#library");
  const l = PS.filter(p => OWN.has(p.id));
  app.innerHTML = `<h2 class="ph">My Library</h2>` + (l.length
    ? `<div class="list">${l.map(p => `<div class="item"><a class="mini" href="#p/${p.id}">${img(p)}<div><b>${esc(p.name)}</b><p class="mute">${esc(p.category)}</p></div></a><button class="pri sm" onclick="dl('${p.id}')">Download</button></div>`).join("")}</div>`
    : `<p class="mute">Nothing here yet. Everything you buy appears here, every time you login.</p>`);
}
function account() {
  if (!user) return needLogin("#account");
  app.innerHTML = `<div class="acc"><div class="av">${esc(user.email[0].toUpperCase())}</div><b>${esc(user.user_metadata?.full_name || "Your account")}</b><p class="mute">${esc(user.email)}</p>
  ${isAdmin() ? `<a class="pri btn" href="#admin">Open admin panel</a>` : ""}<button class="out" onclick="logout()">Logout</button></div>`;
}

/* ---------- admin ---------- */
async function admin() {
  if (!isAdmin()) return app.innerHTML = `<h2 class="ph">Admin</h2><p class="mute">Login with the admin account to continue.</p>`;
  const { data } = await sb.from("orders").select("created_at,amount,user_email,products(name)").eq("status", "paid").order("created_at", { ascending: false });
  const os = data || [], e = PS.find(x => x.id === editId) || {};
  app.innerHTML = `<h2 class="ph">Admin</h2>
  <div class="stats"><div class="stat"><b>\u20B9${os.reduce((s, o) => s + o.amount, 0)}</b>Earned</div><div class="stat"><b>${os.length}</b>Orders</div><div class="stat"><b>${PS.length}</b>Products</div></div>
  <h2 class="ph">${editId ? "Edit product" : "Add product"}</h2>
  <form class="f" onsubmit="save(event)">
    <label>Name<input name="pname" required value="${esc(e.name)}"></label>
    <div class="two"><label>MRP, original price (\u20B9)<input name="mrp" type="number" min="0" value="${esc(e.mrp)}"></label>
    <label>Selling price (\u20B9)<input name="price" type="number" min="0" value="${e.price ?? ""}" ${e.is_free ? "disabled" : "required"}></label></div>
    <label class="ck"><input type="checkbox" name="free" ${e.is_free ? "checked" : ""} onchange="this.form.price.disabled=this.checked;this.form.price.required=!this.checked"> Free product (shows in Free corner, no payment)</label>
    <label>Category<input name="cat" value="${esc(e.category)}" placeholder="e.g. SSC, Class 12, Coding"></label>
    <label>Details<textarea name="desc" rows="5">${esc(e.description)}</textarea></label>
    <label>Cover photo${editId ? " (leave empty to keep)" : ""}<input name="cover" type="file" accept="image/*"></label>
    <label>PDF / eBook file${editId ? " (leave empty to keep)" : ""}<input name="file" type="file" ${editId ? "" : "required"}></label>
    <button class="pri">${editId ? "Save changes" : "Publish"}</button>${editId ? `<button type="button" class="lnk" onclick="editId=null;admin()">Cancel</button>` : ""}
  </form>
  <h2 class="ph">Products</h2>
  <div class="list">${PS.map(p => `<div class="item"><a class="mini" href="#p/${p.id}">${img(p)}<div><b>${esc(p.name)}</b><p class="mute">${p.is_free ? "FREE" : "\u20B9" + p.price + (p.mrp ? " (MRP \u20B9" + p.mrp + ")" : "")} \u00B7 ${esc(p.category)}${p.active ? "" : " \u00B7 hidden"}</p></div></a>
  <div class="acts"><button onclick="edit('${p.id}')">Edit</button><button onclick="toggle('${p.id}',${!p.active})">${p.active ? "Hide" : "Show"}</button><button onclick="del('${p.id}')">Delete</button></div></div>`).join("") || `<div class="item mute">No products yet.</div>`}</div>
  <h2 class="ph">Orders</h2>
  <div class="list">${os.map(o => `<div class="item"><div><b>${esc(o.products?.name)}</b><p class="mute">${esc(o.user_email)} \u00B7 ${new Date(o.created_at).toLocaleString()}</p></div><b>\u20B9${o.amount}</b></div>`).join("") || `<div class="item mute">No orders yet.</div>`}</div>`;
}
async function save(ev) {
  ev.preventDefault();
  const f = ev.target, E = f.elements, b = f.querySelector(".pri"), lbl = b.textContent;
  b.disabled = true; b.textContent = "Saving\u2026";
  try {
    const up = async (bk, fl) => { const p = crypto.randomUUID() + "." + fl.name.split(".").pop(); const { error } = await sb.storage.from(bk).upload(p, fl); if (error) throw error; return p; };
    const fr = E.free.checked;
    const row = { name: E.pname.value, description: E.desc.value, category: E.cat.value || "General", is_free: fr, price: fr ? 0 : +E.price.value, mrp: +E.mrp.value || null };
    if (E.cover.files[0]) row.cover_url = sb.storage.from("covers").getPublicUrl(await up("covers", E.cover.files[0])).data.publicUrl;
    if (E.file.files[0]) row.file_path = await up("files", E.file.files[0]);
    const r = editId ? await sb.from("products").update(row).eq("id", editId) : await sb.from("products").insert(row);
    if (r.error) throw r.error;
    toast(editId ? "Saved" : "Published"); editId = null; await loadProducts(); admin();
  } catch (x) { toast(x.message); b.disabled = false; b.textContent = lbl; }
}
const toggle = async (id, a) => { await sb.from("products").update({ active: a }).eq("id", id); await loadProducts(); admin(); };
const edit = id => { editId = id; admin(); scrollTo(0, 0); };
async function del(id) {
  if (!confirm("Delete this product?")) return;
  const { error } = await sb.from("products").delete().eq("id", id);
  if (error) toast("Can't delete a product that has orders. Hide it instead."); else { await loadProducts(); admin(); }
}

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
  d.querySelector("#myes").onclick = () => { d.remove(); fn(
