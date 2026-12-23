/* Exam's Target part 9: admin - courses (pass) */
const courseOpts = () => '<option value="">No course</option>' + COURSES.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join("");
let cEdit = null;
const _a3 = admin;
admin = async () => { await loadCourses(); await _a3(); if (isAdmin()) { courseAdmin(); bulkAdmin(); await catAdmin(); tidyAdmin(); } };
function courseAdmin() {
  const e = COURSES.find(c => c.id === cEdit) || {};
  $(".stats").insertAdjacentHTML("afterend", `<h2 class="ph">${cEdit ? "Edit course" : "Create course (pass)"}</h2><form class="f" onsubmit="saveCourse(event)">
  <label>Course name<input name="t" required value="${esc(e.title)}"></label>
  <div class="two"><label>Price \u20B9 (0 = free course)<input name="price" type="number" min="0" required value="${e.price ?? ""}"></label><label>MRP \u20B9 (optional)<input name="mrp" type="number" min="0" value="${esc(e.mrp)}"></label></div>
  <label class="ck"><input type="checkbox" name="pin" ${e.pinned ? "checked" : ""}> Pin on the home screen (shown first)</label>
  <label>Days of access (0 = lifetime)<input name="days" type="number" min="0" value="${e.days ?? 30}"></label>
  <label>Course image (optional)${cEdit ? ", leave empty to keep" : ""}<input name="cover" type="file" accept="image/*"></label>
  <label>Description<textarea name="d" rows="3">${esc(e.description)}</textarea></label>
  <label>What the buyer gets (one per line)<textarea name="perks" rows="4" placeholder="No ads&#10;Re-attempts on quizzes&#10;All PDFs in this course">${esc((e.perks || []).join("\n"))}</textarea></label>
  <button class="pri">${cEdit ? "Save course" : "Create course"}</button>${cEdit ? `<button type="button" class="lnk" onclick="cEdit=null;admin()">Cancel</button>` : ""}</form>
  <h2 class="ph">Courses</h2><div class="list">${COURSES.map(c => `<div class="item"><div><b>${esc(c.title)}</b><p class="mute">\u20B9${c.price} - ${c.days ? c.days + " days" : "lifetime"}${c.active ? "" : " - hidden"}${c.pinned ? " - pinned" : ""}</p></div><div class="acts"><button onclick="cSet('${c.id}',{pinned:${!c.pinned}})">${c.pinned ? "Unpin" : "Pin"}</button><button onclick="cEdit='${c.id}';admin();scrollTo(0,0)">Edit</button><button onclick="cSet('${c.id}',{active:${!c.active}})">${c.active ? "Hide" : "Show"}</button><button onclick="cDel('${c.id}')">Delete</button></div></div>`).join("") || '<div class="item mute">No courses yet. Create one above, then choose it when you add a PDF or a quiz.</div>'}</div>`);
}
async function saveCourse(ev) {
  ev.preventDefault(); const E = ev.target.elements;
  const row = { title: E.t.value.trim(), price: +E.price.value, mrp: +E.mrp.value || null, days: +E.days.value || 0, pinned: E.pin.checked, description: E.d.value, perks: E.perks.value.split("\n").map(s => s.trim()).filter(Boolean) };
  const fl = E.cover.files[0];
  if (fl) { const p = crypto.randomUUID() + "." + fl.name.split(".").pop(); const { error } = await sb.storage.from("covers").upload(p, fl); if (error) return toast(error.message); row.cover_url = sb.storage.from("covers").getPublicUrl(p).data.publicUrl; }
  const r = cEdit ? await sb.from("courses").update(row).eq("id", cEdit) : await sb.from("courses").insert(row);
  if (r.error) return toast(r.error.message);
  toast(cEdit ? "Course saved" : "Course created"); cEdit = null; admin();
}
const cSet = async (id, v) => { await sb.from("courses").update(v).eq("id", id); admin(); };
async function cDel(id) {
  if (!confirm("Delete this course? Its PDFs and quizzes stay, but leave the course.")) return;
  const { error } = await sb.from("courses").delete().eq("id", id);
  if (error) return toast("Can't delete a course that was bought. Hide it instead.");
  toast("Course deleted"); admin();
}

/* ---- admin page: every section folds, long lists get a search box and "Show all" ---- */
const ADOPEN = new Set();
function tidyAdmin() {
  const groups = []; let cur = null;
  [...app.children].forEach(el => {
    if (el.matches("h2.ph") && el.textContent.trim() !== "Admin") { cur = { t: el.textContent.trim(), els: [] }; groups.push(cur); el.remove(); }
    else if (cur) cur.els.push(el);
  });
  groups.forEach(g => {
    if (!g.els.length) return;
    const n = g.els.reduce((s, e) => s + e.querySelectorAll(".item:not(.mute)").length, 0), edit = /^Edit /.test(g.t);
    const d = document.createElement("details"); d.className = "adsec"; d.open = edit || ADOPEN.has(g.t);
    d.innerHTML = `<summary>${esc(g.t)}${n ? ` (${n})` : ""}</summary>`;
    g.els[0].before(d); g.els.forEach(e => d.append(e));
    d.addEventListener("toggle", () => d.open ? ADOPEN.add(g.t) : ADOPEN.delete(g.t));
    const rows = [...d.querySelectorAll(".list .item:not(.mute)")], list = d.querySelector(".list");
    if (rows.length > 8 && list) {
      let all = false; const inp = document.createElement("input"), more = document.createElement("button");
      inp.className = "srch"; inp.placeholder = "Search in " + g.t + "..."; more.className = "out sm"; more.textContent = "Show all " + rows.length;
      const apply = () => { const s = inp.value.trim().toLowerCase(); let shown = 0; rows.forEach(r => { const ok = !s || r.textContent.toLowerCase().includes(s); r.hidden = !(ok && (all || s || shown < 8)); if (!r.hidden) shown++; }); more.hidden = all || !!s; };
      inp.oninput = apply; more.onclick = () => { all = true; apply(); };
      list.before(inp); list.after(more); apply();
    }
    if (edit) setTimeout(() => d.scrollIntoView({ behavior: "smooth" }), 60);
  });
}
