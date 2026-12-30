/* Exam's Target part 5/6: ads, PDF reader, PDF preview */
/* ---- AdSense banners (test ads while CFG.AD_TEST is true) ---- */
function adBox() {
  if (!CFG.AD_SLOT || HASPASS || !["home", "free", "quiz", "courses", "course", "detail"].includes(view())) return "";
  return `<div class="ad"><small>Advertisement</small><ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-8212461864193378" data-ad-slot="${CFG.AD_SLOT}" data-ad-format="auto" data-full-width-responsive="true" ${CFG.AD_TEST ? 'data-adtest="on"' : ""}></ins></div>`;
}
function adPush(root) {
  root.querySelectorAll("ins.adsbygoogle:not([data-done])").forEach(i => { i.dataset.done = 1; try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { } });
}
new MutationObserver(() => adPush(document)).observe(document.body, { childList: true, subtree: true });
/* during a quiz: one banner below every 3rd question (outside #app, so tapping options never reloads it) */
function qAd() {
  const a = $("#adq"), k = view() === "play" && Q && Q.z.mode !== "live" && Q.i % 3 === 2 ? "q" + Q.i : "";
  if (a.dataset.k === k) return;
  a.dataset.k = k; a.innerHTML = k ? adBox() : "";
}
const _drawQ = drawQ; drawQ = function () { _drawQ(); qAd(); };
const _route = route; route = function () { _route(); if (view() !== "play") { const a = $("#adq"); a.dataset.k = ""; a.innerHTML = ""; } };
const _finish = finish; finish = async function () { await _finish(); if (view() === "play") app.insertAdjacentHTML("beforeend", adBox()); };

/* ---- pdf.js loader ---- */
let _pdfp = null;
const loadPdfJs = () => _pdfp = _pdfp || (window.pdfjsLib ? Promise.resolve() : loadJS(["https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js", "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js"]).then(() => { pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; })).catch(x => { _pdfp = null; throw x; });

/* ---- online reader (zoom + / -, watermark with the reader's email) ---- */
let RD = null;
async function readPdf(id) {
  if (!user) return needLogin("#read/" + id);
  const p = PS.find(x => x.id === id);
  if (!p || !(OWN.has(id) || p.is_free || isAdmin())) return app.innerHTML = '<p class="mute">You do not have access to this file.</p>';
  app.innerHTML = '<p class="mute">Opening...</p>';
  try {
    await loadPdfJs();
    const pdf = await pdfjsLib.getDocument(await fileUrl(p, false)).promise;
    RD = { pdf, z: 1, n: pdf.numPages, nm: user.email };
  } catch (x) { return app.innerHTML = `<p class="mute">Could not open this file: ${esc(x.message || x)}</p><a class="out btn" href="#library">Back</a>`; }
  app.innerHTML = `<div class="rbar"><button class="out sm" onclick="history.back()">Back</button><b>${esc(p.name)}</b><span><button class="out sm" onclick="rz(-0.25)">-</button> <button class="out sm" onclick="rz(0.25)">+</button></span></div><div id="rp" class="rp"></div>`;
  drawPages();
}
async function rz(d) {
  const cur = [...document.querySelectorAll(".pgbox")].find(x => x.getBoundingClientRect().bottom > 70)?.dataset.n;
  RD.z = Math.min(3, Math.max(0.5, RD.z + d)); await drawPages();
  document.querySelector(`.pgbox[data-n="${cur}"]`)?.scrollIntoView();
}
async function drawPages() {
  const box = $("#rp"), g = RD, v1 = (await g.pdf.getPage(1)).getViewport({ scale: 1 });
  const W = Math.min(box.clientWidth || 360, 900) * g.z, ratio = v1.height / v1.width;
  box.innerHTML = ""; if (g.io) g.io.disconnect();
  g.io = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting) return; const d = e.target; g.io.unobserve(d);
    const pg = await g.pdf.getPage(+d.dataset.n), sc = W / pg.getViewport({ scale: 1 }).width * (devicePixelRatio > 1 ? 1.5 : 1), vp = pg.getViewport({ scale: sc });
    const cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
    const cx = cv.getContext("2d"); await pg.render({ canvasContext: cx, viewport: vp }).promise;
    cx.save(); cx.globalAlpha = .12; cx.fillStyle = "#000"; cx.font = vp.width / 20 + "px sans-serif"; cx.translate(vp.width / 2, vp.height / 2); cx.rotate(-0.6); cx.textAlign = "center"; cx.fillText(g.nm, 0, 0); cx.restore();
    if (RD === g) { d.textContent = ""; d.append(cv); }
  }), { rootMargin: "700px" });
  for (let i = 1; i <= g.n; i++) { const d = document.createElement("div"); d.className = "pgbox"; d.dataset.n = i; d.style.width = W + "px"; d.style.height = W * ratio + "px"; d.textContent = i; box.append(d); g.io.observe(d); }
}

/* ---- product page: Read online + free preview pages ---- */
const _detail = detail;
detail = function (id) {
  _detail(id);
  const p = PS.find(x => x.id === id); if (!p) return;
  const own = OWN.has(p.id) || isAdmin(), b = $(".bar .pri");
  if (b && (own || p.is_free)) { const w = document.createElement("div"); w.className = "dacts"; b.replaceWith(w); w.innerHTML = `<button class="out" onclick="location.hash='#read/${p.id}'">Read online</button>`; w.append(b); }
  const h = $(".desc")?.previousElementSibling;
  if (h && !own && p.preview_urls?.length) h.insertAdjacentHTML("beforebegin", `<h2 class="ph">Free preview</h2><div class="pv">${p.preview_urls.map(u => `<img src="${esc(u)}" alt="" onclick="pvOpen(this.src)">`).join("")}</div><p class="mute">Tap a page to zoom. Buy to read the full file.</p>`);
  app.insertAdjacentHTML("beforeend", adBox());
};
function pvOpen(u) {
  const d = document.createElement("div"); d.className = "mdl zm"; let z = 1;
  d.innerHTML = `<div class="zbar"><button class="out sm" id="zi">+</button><button class="out sm" id="zo">-</button><button class="pri sm" id="zx">Close</button></div><div class="zbox"><img src="${esc(u)}" alt=""></div>`;
  const im = d.querySelector("img"), set = () => im.style.width = z * 100 + "%";
  d.querySelector("#zi").onclick = () => { z = Math.min(4, z + .5); set(); }; d.querySelector("#zo").onclick = () => { z = Math.max(1, z - .5); set(); }; d.querySelector("#zx").onclick = () => d.remove();
  document.body.appendChild(d);
}

/* ---- admin: PYQ flag + choose preview pages (max 3) ---- */
async function makePreviews(file, pages) {
  await loadPdfJs();
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise, urls = [];
  for (const n of pages.filter(n => n <= pdf.numPages)) {
    const pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 1.4 }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
    await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.72)), path = crypto.randomUUID() + ".jpg";
    const { error } = await sb.storage.from("previews").upload(path, blob, { contentType: "image/jpeg" });
    if (error) throw error; urls.push(sb.storage.from("previews").getPublicUrl(path).data.publicUrl);
  }
  return urls;
}
async function pickThumbs(file) {
  const box = $("#pvbox"); box.textContent = "Loading pages..."; await loadPdfJs();
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; box.textContent = "";
  for (let i = 1; i <= Math.min(pdf.numPages, 40); i++) {
    const pg = await pdf.getPage(i), vp = pg.getViewport({ scale: 0.25 }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.className = "th"; cv.dataset.n = i;
    await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
    cv.onclick = () => { cv.classList.toggle("on"); $("#pvin").value = [...box.querySelectorAll(".th.on")].map(c => c.dataset.n).join(","); };
    const w = document.createElement("div"); w.className = "thw"; w.append(cv, Object.assign(document.createElement("small"), { textContent: i })); box.append(w);
  }
}
function prodExtras() {
  const f = document.querySelector('form[onsubmit^="save("]'), e = PS.find(x => x.id === editId) || {};
  if (!f || f.elements.pyq) return;
  f.elements.file.closest("label").insertAdjacentHTML("afterend", `<label class="ck"><input type="checkbox" name="pyq" ${e.pyq ? "checked" : ""}> PYQ (previous year questions)</label>
  <label>Free preview pages, max 3 (example: 1,2)<input name="pv" id="pvin" placeholder="Empty = no preview"></label><div id="pvbox" class="pvbox"></div>
  <label>Add to course<select name="course">${courseOpts()}</select></label><label>Course topic (category)<input name="section" value="${esc(e.section || "")}" placeholder="e.g. Hindi, Maths"></label>`);
  f.elements.course.value = e.course_id || "";
  f.elements.file.onchange = ev => { const fl = ev.target.files[0]; if (fl && /pdf$/i.test(fl.name)) pickThumbs(fl).catch(() => $("#pvbox").textContent = "Pages could not be shown. Type page numbers above."); };
}
const _a2 = admin; admin = async () => { await _a2(); if (isAdmin()) prodExtras(); };
async function save(ev) {
  ev.preventDefault();
  const f = ev.target, E = f.elements, b = f.querySelector(".pri"), lbl = b.textContent;
  b.disabled = true; b.textContent = "Saving...";
  try {
    const up = async (bk, fl) => { const p = crypto.randomUUID() + "." + fl.name.split(".").pop(); const { error } = await sb.storage.from(bk).upload(p, fl); if (error) throw error; return p; };
    const fr = E.free.checked;
    if (!fr && !(+E.price.value > 0) && !E.course?.value) throw new Error("Add a price, or tick Free, or choose a course");
    const row = { name: E.pname.value, description: E.desc.value, category: E.cat.value || "General", is_free: fr, price: fr ? 0 : +E.price.value || 0, mrp: +E.mrp.value || null, pyq: !!E.pyq?.checked, course_id: E.course?.value || null, section: E.section?.value.trim() || null };
    if (E.cover.files[0]) row.cover_url = sb.storage.from("covers").getPublicUrl(await up("covers", E.cover.files[0])).data.publicUrl;
    const fl = E.file.files[0];
    if (fl) {
      row.file_path = await upFile(fl, b);
      const pgs = [...new Set((E.pv?.value || "").split(/[ ,]+/).map(Number).filter(n => n > 0))].sort((a, c) => a - c).slice(0, 3);
      if (pgs.length) { b.textContent = "Making preview..."; row.preview_urls = await makePreviews(fl, pgs); } else row.preview_urls = null;
    }
    const r = editId ? await sb.from("products").update(row).eq("id", editId) : await sb.from("products").insert(row);
    if (r.error) throw r.error;
    toast(editId ? "Saved" : "Published"); editId = null; await loadProducts(); admin();
  } catch (x) { toast(x.message); b.disabled = false; b.textContent = lbl; }
}
