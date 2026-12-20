/* Exam's Target part 11: bulk upload of many quizzes from ONE json file (admin) */
const BULK_PROMPT = 'Make ONE valid JSON file (only JSON, no other text) with 100 quizzes on <TOPIC>.\nIt must be a list. Every item looks like this:\n{"title":"Quiz name","category":"Hindi","description":"one line about the quiz","pyq":false,"questions":[{"q":"Question text","o":["Option A","Option B","Option C","Option D"],"a":"C","e":"short explanation"}]}\nRules: exactly 4 options in "o". "a" is the letter A, B, C or D of the correct option. 50 questions per quiz. "pyq" is true only for previous year questions. Keep every title different.';
function bulkAdmin() {
  app.insertAdjacentHTML("beforeend", `<h2 class="ph">Bulk upload quizzes</h2><form class="f" onsubmit="bulkGo(event)">
  <label>Quizzes file (.json)<input name="bf" type="file" accept=".json,.txt,application/json"></label>
  <label>Or paste the JSON<textarea name="bt" rows="3" placeholder='[{"title":"...","category":"...","questions":[...]}]'></textarea></label>
  <div class="two"><label>Type for ALL quizzes<select name="bmode"><option value="test">Test (timer, leaderboard)</option><option value="practice">Practice (instant answer)</option></select></label>
  <label>Add all to course<select name="bcourse">${courseOpts()}</select></label></div>
  <div class="two"><label>Marks per correct<input name="bmarks" type="number" min="0.1" step="0.01" value="1"></label><label>Default time (minutes)<input name="bmin" type="number" min="1" value="30"></label></div>
  <div class="two"><label class="ck"><input type="checkbox" name="bneg" onchange="$('#bngf').hidden=!this.checked"> Negative marking</label><label id="bngf" hidden>Cut per wrong answer<input name="bnegv" type="number" min="0" step="0.01" value="0.25"></label></div>
  <div class="two"><label>Re-attempt<select name="breat"><option value="pass">Pass holders only</option><option value="all">Everyone</option><option value="none">Not allowed</option></select></label><label>Max re-attempts<input name="bmaxr" type="number" min="0" value="3"></label></div>
  <label class="ck"><input type="checkbox" name="bfeat"> Show every quiz's toppers at the top of the course page (only if a course is chosen)</label>
  <label class="ck"><input type="checkbox" name="bskip" checked> Skip quizzes whose title already exists</label>
  <details><summary>File format and prompt for Gemini</summary><pre>[{"title":"Quiz name","category":"Hindi","description":"optional","section":"optional course topic (default: category)","pyq":false,"minutes":30,"period":"normal","questions":[{"q":"Question","o":["A","B","C","D"],"a":"C","e":"explanation"}]}]</pre>
  <p>Only title, category and questions are needed. Type, negative marking, marks, course and re-attempt are chosen above and apply to every quiz in the file.</p><p><b>Prompt to give Gemini:</b></p><pre>${esc(BULK_PROMPT)}</pre></details>
  <button class="pri">Upload all quizzes</button><p id="bprog" class="mute"></p></form>`);
}
function parseBulk(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error("This is not valid JSON: " + e.message); }
  const list = Array.isArray(j) ? j : j.quizzes;
  if (!Array.isArray(list) || !list.length) throw new Error("No quizzes found. The file must be a list of quizzes.");
  const seen = new Set();
  return list.map((z, i) => {
    const title = String(z.title || z.name || "").trim(), at = "Quiz " + (i + 1) + (title ? " (" + title.slice(0, 40) + ")" : "");
    if (!title) throw new Error(at + ": title is missing");
    if (seen.has(k1(title))) throw new Error(at + ": this title is repeated in the file");
    seen.add(k1(title));
    let qs; try { qs = parseQs(JSON.stringify(z.questions || z.qs || [])); } catch (e) { throw new Error(at + ": " + e.message); }
    const cat = String(z.category || z.cat || "").trim() || "General";
    return { title, category: cat, description: z.description || z.desc || null, section: String(z.section || z.topic || "").trim() || cat, pyq: !!z.pyq, minutes: +(z.minutes || z.time) || 0, period: ["daily", "weekly", "monthly"].includes(z.period) ? z.period : "normal", qs };
  });
}
async function bulkGo(ev) {
  ev.preventDefault();
  const f = ev.target, E = f.elements, b = f.querySelector(".pri"), say = m => $("#bprog").textContent = m, made = [];
  try {
    const file = E.bf.files[0], text = file ? await file.text() : E.bt.value;
    if (!text.trim()) throw new Error("Choose a file or paste the JSON first");
    let list = parseBulk(text); b.disabled = true;
    const course = E.bcourse.value || null, mode = E.bmode.value, total = list.length;
    if (E.bskip.checked) {
      say("Checking titles that already exist...");
      const { data: ex } = await sb.from("quizzes").select("title,course_id");
      const have = new Set((ex || []).filter(x => (x.course_id || null) === course).map(x => k1(x.title)));
      list = list.filter(z => !have.has(k1(z.title)));
      if (!list.length) throw new Error("All " + total + " quizzes already exist, so nothing was uploaded");
    }
    const rows = list.map(z => ({ title: z.title, category: z.category, description: z.description, mode, period: z.period, pyq: z.pyq, featured: !!course && E.bfeat.checked, expires_at: PER[z.period] ? new Date(Date.now() + PER[z.period] * 864e5).toISOString() : null, minutes: z.minutes || +E.bmin.value || 30, marks: +E.bmarks.value || 1, neg: E.bneg.checked ? +E.bnegv.value || 0 : 0, price: 0, course_id: course, section: z.section, reattempt: E.breat.value, max_reattempts: +E.bmaxr.value || 0, qcount: z.qs.length }));
    const ids = [];
    for (let i = 0; i < rows.length; i += 40) {
      say("Creating quizzes " + Math.min(i + 40, rows.length) + "/" + rows.length + "...");
      const part = rows.slice(i, i + 40), { data, error } = await sb.from("quizzes").insert(part).select("id");
      if (error) throw error;
      (data || []).forEach(x => made.push(x.id));
      if (!data || data.length !== part.length) throw new Error("The server did not save every quiz");
      data.forEach(x => ids.push(x.id));
    }
    const qrows = []; list.forEach((z, zi) => z.qs.forEach((r, pi) => qrows.push({ quiz_id: ids[zi], q: r.q, options: r.o, pos: pi, explanation: r.e, _a: r.a })));
    for (let i = 0; i < qrows.length; i += 300) {
      say("Saving questions " + Math.min(i + 300, qrows.length) + "/" + qrows.length + "...");
      const chunk = qrows.slice(i, i + 300), ans = new Map(chunk.map(r => [r.quiz_id + ":" + r.pos, r._a]));
      const { data, error } = await sb.from("questions").insert(chunk.map(({ _a, ...r }) => r)).select("id,quiz_id,pos");
      if (error) throw error;
      const k = await sb.from("answer_keys").insert((data || []).map(r => ({ question_id: r.id, correct: ans.get(r.quiz_id + ":" + r.pos) })));
      if (k.error) throw k.error;
    }
    toast(ids.length + " quizzes uploaded" + (list.length < total ? " (" + (total - list.length) + " skipped, already there)" : "")); admin();
  } catch (x) {
    for (let i = 0; i < made.length; i += 40) await sb.from("quizzes").delete().in("id", made.slice(i, i + 40));
    say("Upload stopped: " + x.message + (made.length ? ". Everything from this file was removed again, so nothing is half uploaded." : "")); b.disabled = false;
  }
}
