/* Exam's Target part 9: admin - courses (pass) */
const courseOpts = () => '<option value="">No course</option>' + COURSES.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join("");
let cEdit = null;
const _a3 = admin;
admin = async () => { await loadCourses(); await _a3(); if (isAdmin()) courseAdmin(); };
function courseAdmin() {
  const e = COURSES.find(c => c.id === cEdit) || {};
  $(".stats").insertAdjacentHTML("afterend", `<h2 class="ph">${cEdit ? "Edit course" : "Create course (pass)"}</h2><form class="f" onsubmit="saveCourse(event)">
  <label>Course name<input name="t" required value="${esc(e.title)}"></label>
  <div class="two"><label>Price \u20B9<input name="price" type="number" min="1" required value="${e.price ?? ""}"></label><label>MRP \u20B9 (optional)<input name="mrp" type="number" min="0" value="${esc(e.mrp)}"></label></div>
  <label>Days of access (0 = lifetime)<input name="days" type="number" min="0" value="${e.days ?? 30}"></label>
  <label>Course image (optional)${cEdit ? ", leave empty to keep" : ""}<input name="cover" type="file" accept="image/*"></label>
  <label>Description<textarea name="d" rows="3">${esc(e.description)}</textarea></label>
  <label>What the buyer gets (one per line)<textarea name="perks" rows="4" placeholder="No ads&#10;Re-attempts on quizzes&#10;All PDFs in this course">${esc((e.perks || []).join("\n"))}</textarea></label>
  <button class="pri">${cEdit ? "Save course" : "Create course"}</button>${cEdit ? `<button type="button" class="lnk" onclick="cEdit=null;admin()">Cancel</button>` : ""}</form>
  <h2 class="ph">Courses</h2><div class="list">${COURSES.map(c => `<div class="item"><div><b>${esc(c.title)}</b><p class="mute">\u20B9${c.price} - ${c.days ? c.days + " days" : "lifetime"}${c.active ? "" : " - hidden"}</p></div><div class="acts"><button onclick="cEdit='${c.id}';admin();scrollTo(0,0)">Edit</button><button onclick="cSet('${c.id}',{active:${!c.active}})">${c.active ? "Hide" : "Show"}</button><button onclick="cDel('${c.id}')">Delete</button></div></div>`).join("") || '<div class="item mute">No courses yet. Create one above, then choose it when you add a PDF or a quiz.</div>'}</div>`);
}
async function saveCourse(ev) {
  ev.preventDefault(); const E = ev.target.elements;
  const row = { title: E.t.value.trim(), price: +E.price.value, mrp: +E.mrp.value || null, days: +E.days.value || 0, description: E.d.value, perks: E.perks.value.split("\n").map(s => s.trim()).filter(Boolean) };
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
