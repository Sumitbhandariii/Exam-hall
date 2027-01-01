/* Exam's Target part 14: premium WhatsApp share card, and search across quizzes and courses */
async function shareCard(o) {
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#4338ca"); g.addColorStop(1, "#7c3aed"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = "#fff"; x.globalAlpha = .08;
  for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(W * [0.1, 0.9, 0.85, 0.15, 0.5][i], H * [0.08, 0.2, 0.85, 0.9, 0.05][i], 130, 0, 7); x.fill(); }
  x.globalAlpha = 1;
  const card = (cx, cy, cw, ch, r) => { x.beginPath(); x.moveTo(cx + r, cy); x.arcTo(cx + cw, cy, cx + cw, cy + ch, r); x.arcTo(cx + cw, cy + ch, cx, cy + ch, r); x.arcTo(cx, cy + ch, cx, cy, r); x.arcTo(cx, cy, cx + cw, cy, r); x.closePath(); };
  const pad = 70, cw = W - pad * 2; let cy = 90;
  x.fillStyle = "#fff"; x.font = "800 54px system-ui,sans-serif"; x.fillText("Exam's Target", pad, cy);
  x.fillStyle = "#e9e5ff"; x.font = "500 30px system-ui,sans-serif"; x.fillText(o.kind, pad, cy + 44);
  cy += 110; card(pad, cy, cw, 430, 36); x.fillStyle = "rgba(255,255,255,.97)"; x.fill();
  const wrap = (t, mw, fs) => { x.font = `700 ${fs}px system-ui,sans-serif`; const words = t.split(" "), lines = []; let l = ""; for (const w of words) { const test = l ? l + " " + w : w; if (x.measureText(test).width > mw && l) { lines.push(l); l = w; } else l = test; } lines.push(l); return lines.slice(0, 3); };
  x.fillStyle = "#111"; const title = wrap(o.title, cw - 80, 46); let ty = cy + 80;
  title.forEach(l => { x.font = "700 46px system-ui,sans-serif"; x.fillText(l, pad + 40, ty); ty += 56; });
  x.fillStyle = "#6b7280"; x.font = "500 30px system-ui,sans-serif"; x.fillText(o.sub, pad + 40, ty + 26);
  x.font = "800 150px system-ui,sans-serif"; x.fillStyle = o.color || "#4338ca"; x.fillText(o.big, pad + 40, cy + 330);
  x.fillStyle = "#6b7280"; x.font = "600 32px system-ui,sans-serif"; x.fillText(o.bigSub, pad + 40, cy + 375);
  if (o.stats) { x.font = "600 28px system-ui,sans-serif"; x.fillStyle = "#374151"; x.fillText(o.stats, pad + 40, cy + 405); }
  cy += 430 + 50;
  x.fillStyle = "#fff"; x.font = "700 38px system-ui,sans-serif"; x.fillText(o.cta || "Can you beat this score?", pad, cy);
  cy += 56; x.font = "500 32px system-ui,sans-serif"; x.fillStyle = "#e9e5ff"; x.fillText("examstarget.com", pad, cy);
  try {
    const qr = await fetch("https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=0&color=4338ca&data=" + encodeURIComponent(o.url || "https://examstarget.com"));
    const bmp = await createImageBitmap(await qr.blob()); card(W - pad - 220, H - pad - 220 - 20, 220, 220, 20); x.fillStyle = "#fff"; x.fill(); x.drawImage(bmp, W - pad - 220 + 10, H - pad - 220 - 10, 200, 200);
  } catch (e) { }
  return new Promise(r => cv.toBlob(b => r(b), "image/png"));
}
async function shareResult(o) {
  const blob = await shareCard(o), file = new File([blob], "examstarget.png", { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Exam's Target", text: o.waText }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = "examstarget-score.png"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 9000);
  window.open("https://wa.me/?text=" + encodeURIComponent(o.waText), "_blank");
  toast("Image saved. Attach it to the WhatsApp chat that just opened.");
}
function shareBtn(o) { return `<button class="out" onclick='shareResult(${JSON.stringify(o).replace(/'/g, "&#39;")})'>&#128241; Share result</button>`; }

/* ---- hook into the quiz result screens ---- */
const _fin13 = finish;
finish = async function () {
  const z = Q?.z, n = Q?.qs.length, pr = z?.mode === "practice"; await _fin13();
  if (!z || view() !== "play") return;
  const url = location.origin + location.pathname + "#q/" + z.id;
  const o = pr
    ? { kind: "Practice Quiz", title: z.title, sub: esc(z.category), big: Q.sc + "/" + n, bigSub: "correct answers", color: "#16a34a", cta: "Try this practice quiz", url, waText: `I scored ${Q.sc}/${n} on "${z.title}" (Practice) on Exam's Target! Try it: ${url}` }
    : { kind: "Test Quiz", title: z.title, sub: esc(z.category), big: f2(lastResult.score) + "/" + f2(lastResult.total), bigSub: "marks scored", stats: `${lastResult.correct} right - ${lastResult.wrong} wrong`, color: "#4338ca", cta: "Can you beat this score?", url, waText: `I scored ${f2(lastResult.score)}/${f2(lastResult.total)} on "${z.title}" on Exam's Target. Can you beat me? ${url}` };
  $(".acc")?.insertAdjacentHTML("beforeend", shareBtn(o));
};
let lastResult = {};
const _sub13 = sb.rpc.bind(sb);
sb.rpc = async (fn, a) => { const r = await _sub13(fn, a); if (fn === "submit_attempt" && r.data) lastResult = r.data; return r; };

/* ---- course page: share a "I am learning on ..." card ---- */
const _cp13 = coursePage;
coursePage = async function (id) {
  await _cp13(id); const c = COURSES.find(x => x.id === id); if (!c) return;
  const url = location.origin + location.pathname + "#course/" + id;
  $(".qn")?.insertAdjacentHTML("beforeend", shareBtn({ kind: "Course", title: c.title, sub: c.days ? c.days + " days access" : "Lifetime access", big: "\u20B9" + c.price, bigSub: c.mrp > c.price ? "was \u20B9" + c.mrp : "", color: "#dc2626", cta: "Join me on Exam's Target", url, waText: `Check out "${c.title}" on Exam's Target: ${url}` }));
};

/* ---- search also matches quizzes and courses (not only PDFs) ---- */
let SRCH = { z: [], c: [] }, srchLoaded = 0;
async function ensureSearchData() {
  if (Date.now() - srchLoaded < 30000) return;
  const [z, c] = await Promise.all([sb.from("quizzes").select("id,title,category,mode,active").eq("active", true), sb.from("courses").select("id,title,active").eq("active", true)]);
  SRCH = { z: z.data || [], c: c.data || [] }; srchLoaded = Date.now();
}
const _dg13 = drawGrid;
drawGrid = function () {
  _dg13(); const s = q.trim().toLowerCase(); const grid = $("#grid"); if (!s || !grid) return;
  ensureSearchData().then(() => {
    if (q.trim().toLowerCase() !== s) return;
    const zs = SRCH.z.filter(z => (z.title + z.category).toLowerCase().includes(s)).slice(0, 6);
    const cs = SRCH.c.filter(c => c.title.toLowerCase().includes(s)).slice(0, 4);
    if (!zs.length && !cs.length) return;
    grid.insertAdjacentHTML("beforebegin", `${cs.length ? `<p class="mute" style="margin:10px 0 4px">Courses</p><div class="list">${cs.map(c => `<a class="item" href="#course/${c.id}"><b>${esc(c.title)}</b><span class="mute">Open</span></a>`).join("")}</div>` : ""}
    ${zs.length ? `<p class="mute" style="margin:10px 0 4px">Quizzes</p><div class="list">${zs.map(z => `<a class="item" href="#q/${z.id}"><span><i class="bd ${z.mode}">${z.mode === "live" ? "LIVE" : z.mode === "practice" ? "QUIZ" : "TEST"}</i> <b>${esc(z.title)}</b></span><span class="mute">${esc(z.category)}</span></a>`).join("")}</div>` : ""}`);
  });
};
