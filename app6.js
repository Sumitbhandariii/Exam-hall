/* Exam's Target part 7: courses (pass), cart, pass popup */
let COURSES = [], MEM = [], HASPASS = false, PROF = null, CART = JSON.parse(localStorage.getItem("cart") || "[]");
const rs = n => "\u20B9" + n;
const memOf = c => MEM.find(m => m.course_id === c && new Date(m.expires_at) > new Date());
const till = m => new Date(m.expires_at).getFullYear() > 3000 ? "Lifetime" : "till " + new Date(m.expires_at).toLocaleDateString();
async function loadCourses() { const { data } = await sb.from("courses").select("*").order("created_at", { ascending: false }); COURSES = data || []; }
async function loadMem() {
  MEM = []; PROF = null; HASPASS = false; if (!user) return;
  const [m, p] = await Promise.all([sb.from("memberships").select("course_id,expires_at").eq("user_id", user.id), sb.from("profiles").select("display_name,avatar_url").eq("user_id", user.id).maybeSingle()]);
  MEM = m.data || []; PROF = p.data; HASPASS = MEM.some(x => new Date(x.expires_at) > new Date());
  PS.filter(p => p.course_id && memOf(p.course_id)).forEach(p => OWN.add(p.id));   // course PDFs count as owned
}
async function ownedQuizzes() {
  const cids = MEM.filter(m => new Date(m.expires_at) > new Date()).map(m => m.course_id), ids = [...OWNQ];
  if (!cids.length && !ids.length) return [];
  const f = [ids.length ? `id.in.(${ids})` : null, cids.length ? `course_id.in.(${cids})` : null].filter(Boolean).join(",");
  return (await sb.from("quizzes").select("*").or(f)).data || [];
}

/* ---- cart ---- */
const cartBadge = () => { const n = $("#cartn"); n.textContent = CART.length; n.hidden = !CART.length; };
const cartSave = () => { localStorage.setItem("cart", JSON.stringify(CART)); cartBadge(); };
function addCart(k, id) { if (CART.some(x => x.k === k && x.id === id)) return toast("Already in your cart"); CART.push({ k, id }); cartSave(); toast("Added to cart"); }
const rmCart = i => { CART.splice(i, 1); cartSave(); cartPage(); };
function cartPage() {
  CART = CART.filter(x => (x.k === "c" ? COURSES : PS).some(y => y.id === x.id && y.price > 0)); cartSave();
  const rows = CART.map((x, i) => ({ i, x, it: x.k === "c" ? COURSES.find(c => c.id === x.id) : PS.find(p => p.id === x.id) }));
  const total = rows.reduce((s, r) => s + r.it.price, 0);
  app.innerHTML = `<h2 class="ph">Cart</h2>${rows.length ? `<div class="list">${rows.map(r => `<div class="item"><div><i class="bd">${r.x.k === "c" ? "COURSE" : "PDF"}</i> <b>${esc(r.it.title || r.it.name)}</b><p class="mute">${rs(r.it.price)}</p></div><button class="out sm" onclick="rmCart(${r.i})">Remove</button></div>`).join("")}</div>
  <div class="qn"><b class="tot">Total ${rs(total)}</b><button class="pri" onclick="payItems(CART.slice())">Pay ${rs(total)}</button></div>` : '<p class="mute">Your cart is empty. Add PDFs or courses to buy them together.</p>'}${adBox()}`;
}
async function payItems(items) {
  if (!user) return needLogin(location.hash || "#home");
  const { data, error } = await sb.functions.invoke("razorpay", { body: { action: "create", items } });
  if (error || data?.error) return toast(data?.error || "Could not start payment. Try again.");
  if (!window.Razorpay) await loadJS(["https://checkout.razorpay.com/v1/checkout.js"]).catch(() => 0);
  if (!window.Razorpay) return toast("Payment window could not load.");
  new Razorpay({
    key: data.key, amount: data.amount, currency: "INR", name: CFG.STORE, description: data.name, order_id: data.order_id,
    prefill: { email: user.email }, theme: { color: "#111111" },
    handler: async r => {
      const v = await sb.functions.invoke("razorpay", { body: { action: "verify", order_id: r.razorpay_order_id, payment_id: r.razorpay_payment_id, signature: r.razorpay_signature } });
      if (!v.data?.ok) return toast("Payment could not be verified. Contact support with your payment ID.");
      CART = CART.filter(c => !items.some(i => i.k === c.k && i.id === c.id)); cartSave();
      await loadOwn(); await loadMem(); toast("Payment successful"); location.hash = "#library";
    }
  }).open();
}

/* ---- courses ---- */
const coff = c => c.mrp > c.price ? Math.round((1 - c.price / c.mrp) * 100) : 0;
const cprice = c => `<span class="pr">${rs(c.price)}</span>${coff(c) ? `<s>${rs(c.mrp)}</s><span class="off">${coff(c)}% off</span>` : ""}`;
const ccard = c => `<a class="ccard" href="#course/${c.id}"><i class="cbd">${c.days ? c.days + " days" : "Lifetime"}</i><h3>${esc(c.title)}</h3><p class="mute">${esc((c.perks || []).slice(0, 3).join(" - "))}</p><div class="pl">${cprice(c)}</div>${memOf(c.id) ? '<span class="own">Active</span>' : ""}</a>`;
function coursesPage() {
  const l = COURSES.filter(c => c.active);
  app.innerHTML = `<h2 class="ph">Courses</h2><p class="mute">PDFs and quizzes together. While a course is active: no ads and re-attempts.</p>${l.length ? `<div class="grid2">${l.map(ccard).join("")}</div>` : '<p class="mute">No courses yet.</p>'}${adBox()}`;
}
async function coursePage(id) {
  const c = COURSES.find(x => x.id === id); if (!c) return app.innerHTML = '<p class="mute">Course not found.</p>';
  app.innerHTML = '<p class="mute">Loading...</p>';
  const { data: zs } = await sb.from("quizzes").select("*").eq("course_id", id).eq("active", true);
  const m = memOf(id), open = m || isAdmin();
  const items = [...PS.filter(p => p.course_id === id && p.active).map(p => ({ k: "p", t: p.name, s: p.section, id: p.id })), ...(zs || []).filter(alive).map(z => ({ k: "q", t: z.title, s: z.section, id: z.id, mode: z.mode }))];
  const secs = {}; items.forEach(i => (secs[i.s || "General"] = secs[i.s || "General"] || []).push(i));
  app.innerHTML = `<div class="hero"><h1>${esc(c.title)}</h1><p>${c.days ? c.days + " days access" : "Lifetime access"}</p></div>
  <div class="pl big">${cprice(c)}</div>${m ? `<p class="own">Active - ${till(m)}</p>` : ""}${c.description ? `<p class="desc">${esc(c.description)}</p>` : ""}
  <ul class="feat">${(c.perks || []).map(x => `<li>${esc(x)}</li>`).join("")}</ul>
  <div class="qn">${m ? `<button class="pri" onclick="payItems([{k:'c',id:'${id}'}])">Extend for ${rs(c.price)}</button>` : `<button class="out" onclick="addCart('c','${id}')">Add to cart</button><button class="pri" onclick="payItems([{k:'c',id:'${id}'}])">Buy now</button>`}</div>
  <h2 class="ph">Inside this course</h2>${Object.entries(secs).map(([s, l]) => `<h3 class="sech">${esc(s)}</h3><div class="list">${l.map(i => `<a class="item" href="#${i.k === "p" ? "p" : "q"}/${i.id}"><span><i class="bd ${i.k === "q" ? i.mode : ""}">${i.k === "p" ? "PDF" : i.mode === "live" ? "LIVE" : i.mode === "practice" ? "QUIZ" : "TEST"}</i> ${esc(i.t)}</span><span class="mute">${open ? "Open" : "Locked"}</span></a>`).join("")}</div>`).join("") || '<p class="mute">Content will be added soon.</p>'}${adBox()}`;
}
function passPopup(cid) {
  const l = COURSES.filter(c => c.active && (!cid || c.id === cid)), d = document.createElement("div"); d.className = "mdl";
  d.innerHTML = `<div class="mbox pp"><h2>Get a pass</h2>${l.length ? l.map(c => `<div class="pcard"><b>${esc(c.title)}</b> <span class="pr">${rs(c.price)}</span><ul class="feat">${((c.perks || []).length ? c.perks : ["No ads", "Re-attempts", "All PDFs and quizzes in the course"]).map(x => `<li>${esc(x)}</li>`).join("")}</ul><p class="mute">${c.days ? c.days + " days" : "Lifetime"}</p><button class="pri" onclick="this.closest('.mdl').remove();payItems([{k:'c',id:'${c.id}'}])">Buy for ${rs(c.price)}</button></div>`).join("") : '<p class="mute">No pass is available right now.</p>'}<button class="out" id="pno">Close</button></div>`;
  document.body.appendChild(d); d.querySelector("#pno").onclick = () => d.remove();
}

/* ---- hooks into existing pages ---- */
const _h6 = home;
home = function (free) {
  _h6(free); if (free) return;
  const l = COURSES.filter(c => c.active).slice(0, 6), hero = $(".hero");
  if (l.length && hero) hero.insertAdjacentHTML("afterend", `<h2 class="ph">Courses</h2><div class="hs">${l.map(ccard).join("")}</div>`);
  app.insertAdjacentHTML("beforeend", foot());
};
const _d6 = detail;
detail = function (id) {
  _d6(id);
  const p = PS.find(x => x.id === id); if (!p) return;
  const buy = $(".bar > .pri");
  if (buy && !OWN.has(p.id) && !isAdmin() && !p.is_free) {
    const w = document.createElement("div"); w.className = "dacts"; buy.replaceWith(w);
    w.innerHTML = `<button class="out" onclick="addCart('p','${p.id}')">Add to cart</button>`; w.append(buy);
  }
  const c = p.course_id && COURSES.find(x => x.id === p.course_id);
  if (c) $(".feat")?.insertAdjacentHTML("beforeend", `<li>Also in the course <a href="#course/${c.id}"><b>${esc(c.title)}</b></a></li>`);
};
const _l6 = library;
library = async function (keep) {
  await _l6(keep); if (!user) return;
  const act = MEM.filter(m => new Date(m.expires_at) > new Date()).map(m => ({ m, c: COURSES.find(x => x.id === m.course_id) })).filter(x => x.c);
  if (act.length) $("h2.ph").insertAdjacentHTML("afterend", `<div class="list" style="margin-bottom:12px">${act.map(({ m, c }) => `<a class="item" href="#course/${c.id}"><span><i class="bd">COURSE</i> <b>${esc(c.title)}</b></span><span class="mute">${till(m)}</span></a>`).join("")}</div>`);
};
             
