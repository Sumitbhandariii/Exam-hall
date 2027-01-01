/* Exam's Target part 7: courses (pass), cart, pass popup */
let COURSES = [], MEM = [], HASPASS = false, PROF = null, CART = [];
const rs = n => "\u20B9" + n;
const memOf = c => MEM.find(m => m.course_id === c && new Date(m.expires_at) > new Date());
const life = m => new Date(m.expires_at).getFullYear() > 3000;
const till = m => life(m) ? "Lifetime" : "Valid till " + new Date(m.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const daysLeft = m => { if (life(m)) return "Lifetime access"; const d = Math.max(0, Math.ceil((new Date(m.expires_at) - Date.now()) / 864e5)); return d + (d === 1 ? " day left" : " days left"); };
const passCard = (m, c) => `<a class="ccard pc" href="#course/${c.id}">${c.cover_url ? `<img class="cth" src="${esc(c.cover_url)}" alt="">` : ""}<div><i class="cbd">COURSE</i> <span class="act">Active</span><h3>${esc(c.title)}</h3><p class="mute">${till(m)}</p><b class="dl">${daysLeft(m)}</b></div></a>`;
async function loadCourses() { const { data } = await sb.from("courses").select("*").order("created_at", { ascending: false }); COURSES = data || []; }
async function loadMem() {
  MEM = []; PROF = null; HASPASS = false; if (!user) return;
  const [m, p] = await Promise.all([sb.from("memberships").select("course_id,expires_at").eq("user_id", user.id), sb.from("profiles").select("display_name,avatar_url").eq("user_id", user.id).maybeSingle()]);
  MEM = m.data || []; PROF = p.data; HASPASS = MEM.some(x => new Date(x.expires_at) > new Date());
  PS.filter(p => p.course_id && (memOf(p.course_id) || isFreeC(p.course_id))).forEach(p => OWN.add(p.id));   // course PDFs count as owned
}
async function ownedQuizzes() {
  const cids = MEM.filter(m => new Date(m.expires_at) > new Date()).map(m => m.course_id), ids = [...OWNQ];
  if (!cids.length && !ids.length) return [];
  const f = [ids.length ? `id.in.(${ids})` : null, cids.length ? `course_id.in.(${cids})` : null].filter(Boolean).join(",");
  return (await sb.from("quizzes").select("*").or(f)).data || [];
}

/* ---- cart: one cart per account (saved in the database). Visitors who are not logged in use this browser until they login ---- */
localStorage.removeItem("cart");                      // the old cart that was shared by everyone on this phone
const gKey = "cart_guest", inCart = (k, id) => CART.some(x => x.k === k && x.id === id);
const cartBadge = () => { const n = $("#cartn"); n.textContent = CART.length; n.hidden = !CART.length; };
const _streakEl = () => { const e = $("#streakbox"); if (e) e.innerHTML = streakBadge(); };
const cartBtn = (k, id) => `<button class="out ${inCart(k, id) ? "added" : ""}" data-cart="${k}:${id}" onclick="cartClick('${k}','${id}')">${inCart(k, id) ? "Added to cart" : "Add to cart"}</button>`;
const refreshCartBtns = () => document.querySelectorAll("[data-cart]").forEach(b => { const [k, id] = b.dataset.cart.split(":"), on = inCart(k, id); b.textContent = on ? "Added to cart" : "Add to cart"; b.classList.toggle("added", on); });
const cartClick = (k, id) => inCart(k, id) ? (location.hash = "#cart") : addCart(k, id);
let CDB = true;                                         // false = cart_items table is missing: keep THIS account's cart on this phone
const lkey = () => user ? "cart_u_" + user.id : gKey, saveLocal = () => localStorage.setItem(lkey(), JSON.stringify(CART));
const upRows = l => l.map(x => ({ user_id: user.id, kind: x.k, item_id: x.id }));
async function loadCart() {
  CART = []; CDB = true;
  if (user) {
    const extra = [...JSON.parse(localStorage.getItem(lkey()) || "[]"), ...JSON.parse(localStorage.getItem(gKey) || "[]")];
    const { data, error } = await sb.from("cart_items").select("kind,item_id").eq("user_id", user.id).order("created_at");
    if (error) { CDB = false; CART = extra.filter((x, i) => extra.findIndex(y => y.k === x.k && y.id === x.id) === i); saveLocal(); localStorage.removeItem(gKey); }
    else {
      CART = (data || []).map(r => ({ k: r.kind, id: r.item_id }));
      const add = extra.filter((x, i) => !CART.some(c => c.k === x.k && c.id === x.id) && extra.findIndex(y => y.k === x.k && y.id === x.id) === i);
      if (add.length) { const r = await sb.from("cart_items").upsert(upRows(add), { onConflict: "user_id,kind,item_id", ignoreDuplicates: true }); if (!r.error) { CART.push(...add); localStorage.removeItem(lkey()); localStorage.removeItem(gKey); } }
    }
  } else CART = JSON.parse(localStorage.getItem(gKey) || "[]");
  cartBadge(); refreshCartBtns();
}
async function addCart(k, id) {
  if (inCart(k, id)) return;
  CART.push({ k, id });
  if (user && CDB) { const { error } = await sb.from("cart_items").upsert({ user_id: user.id, kind: k, item_id: id }, { onConflict: "user_id,kind,item_id", ignoreDuplicates: true }); if (error) CDB = false; }
  if (!user || !CDB) saveLocal();
  cartBadge(); refreshCartBtns(); toast("Added to cart");
}
async function rmCart(i) {
  const x = CART.splice(i, 1)[0];
  if (user && CDB) { const { error } = await sb.from("cart_items").delete().eq("user_id", user.id).eq("kind", x.k).eq("item_id", x.id); if (error) CDB = false; }
  if (!user || !CDB) saveLocal();
  cartBadge(); cartPage();
}
async function cartClear(items) {
  CART = CART.filter(c => !items.some(i => i.k === c.k && i.id === c.id));
  if (user && CDB) for (const i of items) await sb.from("cart_items").delete().eq("user_id", user.id).eq("kind", i.k).eq("item_id", i.id);
  if (!user || !CDB) saveLocal();
  cartBadge();
}
function cartPage() {
  CART = CART.filter(x => (x.k === "c" ? COURSES : PS).some(y => y.id === x.id && y.price > 0));
  const rows = CART.map((x, i) => ({ i, x, it: x.k === "c" ? COURSES.find(c => c.id === x.id) : PS.find(p => p.id === x.id) }));
  const total = rows.reduce((s, r) => s + r.it.price, 0);
  app.innerHTML = `<h2 class="ph">Cart</h2>${rows.length ? `<div class="list">${rows.map(r => `<div class="item"><div><i class="bd">${r.x.k === "c" ? "COURSE" : "PDF"}</i> <b>${esc(r.it.title || r.it.name)}</b><p class="mute">${rs(r.it.price)}</p></div><button class="out sm" onclick="rmCart(${r.i})">Remove</button></div>`).join("")}</div>
  <div class="qn"><b class="tot">Total ${rs(total)}</b><button class="pri" onclick="payItems(CART.slice())">Pay ${rs(total)}</button></div>` : '<p class="mute">Your cart is empty. Add PDFs or courses to buy them together.</p>'}${adBox()}`;
}
/* shows the REAL reason when the server function fails (not just "non-2xx") */
async function fnMsg(error, data) {
  if (data?.error) return data.error;
  if (!error) return "";
  try { const j = await error.context.json(); return j.error || j.message || j.msg || error.message; } catch (e) { return error.message; }
}
buy = id => payItems([{ k: "p", id }]);          // one PDF: same payment flow as the cart
buyQuiz = id => payItems([{ k: "q", id }]);
async function payItems(items) {
  if (!user) return needLogin(location.hash || "#home");
  const { data, error } = await sb.functions.invoke("razorpay", { body: { action: "create", items } });
  if (error || data?.error) return toast("Payment: " + ((await fnMsg(error, data)) || "could not start. Try again."));
  if (!window.Razorpay) await loadJS(["https://checkout.razorpay.com/v1/checkout.js"]).catch(() => 0);
  if (!window.Razorpay) return toast("Payment window could not load.");
  new Razorpay({
    key: data.key, amount: data.amount, currency: "INR", name: CFG.STORE, image: location.origin + "/icon-192.png", description: data.name, order_id: data.order_id,
    prefill: { email: user.email }, theme: { color: "#111111" },
    handler: async r => {
      const v = await sb.functions.invoke("razorpay", { body: { action: "verify", order_id: r.razorpay_order_id, payment_id: r.razorpay_payment_id, signature: r.razorpay_signature } });
      if (!v.data?.ok) return toast("Payment could not be verified (" + ((await fnMsg(v.error, v.data)) || "unknown") + "). Contact support with your payment ID " + r.razorpay_payment_id);
      await cartClear(items);
      await loadOwn(); await loadMem(); toast("Payment successful"); location.hash = "#library";
    }
  }).open();
}

/* ---- courses ---- */
const coff = c => c.mrp > c.price ? Math.round((1 - c.price / c.mrp) * 100) : 0;
const cprice = c => c.price === 0 ? '<span class="free">FREE</span>' : `<span class="pr">${rs(c.price)}</span>${coff(c) ? `<s>${rs(c.mrp)}</s><span class="off">${coff(c)}% off</span>` : ""}`;
const ccard = c => `<a class="ccard" href="#course/${c.id}">${c.cover_url ? `<img class="cimg" src="${esc(c.cover_url)}" alt="">` : ""}<i class="cbd">${c.days ? c.days + " days" : "Lifetime"}</i><h3>${esc(c.title)}</h3><p class="mute">${esc((c.perks || []).slice(0, 3).join(" - "))}</p><div class="pl">${cprice(c)}</div>${memOf(c.id) ? '<span class="own">Active</span>' : ""}</a>`;
function coursesPage() {
  const l = [...COURSES.filter(c => c.active)].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  app.innerHTML = `<h2 class="ph">Courses</h2><p class="mute">PDFs and quizzes together. While a course is active: no ads and re-attempts.</p>${l.length ? `<div class="grid2">${l.map(ccard).join("")}</div>` : '<p class="mute">No courses yet.</p>'}${adBox()}`;
}
function passPopup(cid) {
  const l = COURSES.filter(c => c.active && c.price > 0 && (!cid || c.id === cid)), d = document.createElement("div"); d.className = "mdl";
  d.innerHTML = `<div class="mbox pp"><h2>Get a pass</h2>${l.length ? l.map(c => `<div class="pcard"><b>${esc(c.title)}</b> <span class="pr">${rs(c.price)}</span><ul class="feat">${((c.perks || []).length ? c.perks : ["No ads", "Re-attempts", "All PDFs and quizzes in the course"]).map(x => `<li>${esc(x)}</li>`).join("")}</ul><p class="mute">${c.days ? c.days + " days" : "Lifetime"}</p><button class="pri" onclick="this.closest('.mdl').remove();payItems([{k:'c',id:'${c.id}'}])">Buy for ${rs(c.price)}</button></div>`).join("") : '<p class="mute">No pass is available right now.</p>'}<button class="out" id="pno">Close</button></div>`;
  document.body.appendChild(d); d.querySelector("#pno").onclick = () => d.remove();
}

/* ---- hooks into existing pages ---- */
const _h6 = home;
home = function (free) {
  _h6(free); if (free) return;
  const l = [...COURSES.filter(c => c.active)].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)).slice(0, 6), hero = $(".hero");
  if (l.length && hero) hero.insertAdjacentHTML("afterend", `<h2 class="ph">Courses</h2><div class="hs">${l.map(ccard).join("")}<a class="ccard more" href="#courses"><b>View all courses</b><span>Explore everything &rsaquo;</span></a></div>`);
  app.insertAdjacentHTML("beforeend", foot());
};
const _d6 = detail;
detail = function (id) {
  _d6(id);
  const p = PS.find(x => x.id === id); if (!p) return;
  const buy = $(".bar > .pri");
  if (buy && p.course_id && !(p.price > 0) && !p.is_free && !OWN.has(p.id) && !isAdmin()) {
    $(".bar .pl").innerHTML = '<span class="mute">Part of a course</span>';
    buy.replaceWith(Object.assign(document.createElement("button"), { className: "pri", textContent: "View course", onclick: () => location.hash = "#course/" + p.course_id }));
    return;
  }
  if (buy && !OWN.has(p.id) && !isAdmin() && !p.is_free) {
    const w = document.createElement("div"); w.className = "dacts"; buy.replaceWith(w);
    w.innerHTML = cartBtn("p", p.id); w.append(buy);
  }
  const c = p.course_id && COURSES.find(x => x.id === p.course_id);
  if (c) $(".feat")?.insertAdjacentHTML("beforeend", `<li>Also in the course <a href="#course/${c.id}"><b>${esc(c.title)}</b></a></li>`);
};
const _l6 = library;
library = async function (keep) {
  await _l6(keep); if (!user) return;
  const act = MEM.filter(m => new Date(m.expires_at) > new Date()).map(m => ({ m, c: COURSES.find(x => x.id === m.course_id) })).filter(x => x.c);
  if (act.length) $("h2.ph").insertAdjacentHTML("afterend", `<div class="pcs">${act.map(({ m, c }) => passCard(m, c)).join("")}</div>`);
};
