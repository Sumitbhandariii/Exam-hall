// Game logic of ONE live quiz. No Cloudflare code in here, so it can be tested anywhere.
// Same timing rule as the database: each question = q_secs to answer + 6 seconds to show the answer.
export class Room {
  constructor(quizId, env, deps = {}) {
    this.id = quizId; this.env = env;
    this.now = deps.now || (() => Date.now());
    this.fetch = deps.fetch || ((...a) => fetch(...a));
    this.st = deps.setTimeout || setTimeout; this.ct = deps.clearTimeout || clearTimeout;
    this.revealMs = deps.reveal ?? 6000;
    this.conns = new Set(); this.ans = []; this.timer = null; this.loadP = null;
    this.persisted = new Set(); this.pending = []; this.sent = { idx: -1, phase: "" };
  }
  H(key, extra = {}) {                                   // old service_role keys are JWTs, new secret keys are not
    const h = { apikey: key, "Content-Type": "application/json", ...extra };
    if (key.startsWith("eyJ")) h.Authorization = "Bearer " + key;
    return h;
  }
  async rest(path, opt = {}) {
    const r = await this.fetch(this.env.SUPABASE_URL + "/rest/v1/" + path, { ...opt, headers: this.H(this.env.SUPABASE_SERVICE_KEY, opt.headers) });
    if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status);
    return opt.method === "POST" ? null : r.json();
  }
  load() { if (!this.loadP) this.loadP = this._load().catch(e => { this.loadP = null; throw e; }); return this.loadP; }
  async _load() {
    const [z] = await this.rest(`quizzes?id=eq.${this.id}&mode=eq.live&active=eq.true&select=id,title,starts_at,q_secs,marks,neg`);
    if (!z) throw new Error("Live quiz not found");
    const qs = await this.rest(`questions?quiz_id=eq.${this.id}&order=pos,id&select=id,q,options,explanation`);
    const ks = qs.length ? await this.rest(`answer_keys?question_id=in.(${qs.map(q => q.id).join(",")})&select=question_id,correct`) : [];
    const key = Object.fromEntries(ks.map(k => [k.question_id, k.correct]));
    this.z = z; this.qs = qs.map(q => ({ ...q, correct: key[q.id] })); this.n = this.qs.length;
    this.start = Date.parse(z.starts_at); this.qms = z.q_secs * 1000; this.cyc = this.qms + this.revealMs;
    this.ans = this.qs.map(() => new Map());
  }
  state(t = this.now()) {
    const el = t - this.start;
    if (el < 0) return { status: "waiting", starts_in: Math.ceil(-el / 1000) };
    const idx = Math.floor(el / this.cyc);
    if (idx >= this.n) return { status: "finished" };
    const off = el - idx * this.cyc, answer = off < this.qms;
    return { status: "live", idx, off, phase: answer ? "answer" : "reveal", rem: Math.ceil(((answer ? this.qms : this.cyc) - off) / 1000), nextIn: (answer ? this.qms : this.cyc) - off };
  }
  agg(idx) {                                              // counts per option + names grouped by option (A, B, C, D)
    const counts = [0, 0, 0, 0], per = [[], [], [], []], feed = [];
    for (const a of this.ans[idx].values()) { counts[a.c]++; per[a.c].push(a); }
    per.forEach((l, k) => l.slice(-15).forEach(a => feed.push({ name: a.name, av: a.av, choice: k })));
    return { counts: counts.map((cnt, opt) => ({ opt, cnt })), feed };
  }
  send(s, o) { try { s.send(typeof o === "string" ? o : JSON.stringify(o)); } catch (e) { } }
  all(o) { const j = JSON.stringify(o); for (const s of this.conns) if (s.user) this.send(s, j); }

  async onMessage(s, raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === "hello" && !s.user) return this.hello(s, m.token);
    if (m.t === "ans" && s.user) return this.answer(s, m);
  }
  async hello(s, token) {
    try {
      const r = await this.fetch(this.env.SUPABASE_URL + "/rest/v1/rpc/live_join", { method: "POST", headers: { apikey: this.env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ p_quiz: this.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || j.message || "Please login again");
      await this.load();
      s.user = { uid: j.uid, name: j.name, av: j.av }; s.answered = -1; this.conns.add(s);
      this.sync(s); this.run();
    } catch (e) { this.send(s, { t: "error", error: String(e.message || e) }); try { s.close(); } catch (x) { } }
  }
  sync(s) {                                               // what a person who just joined (or reconnected) needs to see
    const st = this.state();
    if (st.status === "waiting") return this.send(s, { t: "wait", starts_in: st.starts_in, n: this.n });
    if (st.status === "finished") return this.send(s, { t: "end" });
    const q = this.qs[st.idx], mine = this.ans[st.idx].get(s.user.uid);
    s.answered = mine ? st.idx : -1;
    const m = { t: "q", idx: st.idx, n: this.n, rem: st.rem, q: { id: q.id, q: q.q, options: q.options }, mine: mine ? mine.c : null };
    if (mine || st.phase === "reveal") Object.assign(m, this.agg(st.idx));
    if (st.phase === "reveal") Object.assign(m, { phase: "reveal", correct: q.correct, exp: q.explanation });
    this.send(s, m);
  }
  answer(s, m) {
    const st = this.state();
    if (st.status !== "live" || st.phase !== "answer") return this.send(s, { t: "error", error: "Time is up for this question" });
    const q = this.qs[st.idx], c = m.c;
    if (m.q !== q.id || !(c >= 0 && c <= 3) || this.ans[st.idx].has(s.user.uid)) return;
    const ok = q.correct === c;
    this.ans[st.idx].set(s.user.uid, { c, ok, pts: ok ? +this.z.marks : -(+this.z.neg), ms: Math.round(st.off), name: s.user.name, av: s.user.av, uid: s.user.uid });
    s.answered = st.idx;
    this.send(s, { t: "ack", idx: st.idx, c });
    this.send(s, { t: "agg", idx: st.idx, ...this.agg(st.idx) });
  }
  drop(s) { this.conns.delete(s); if (!this.conns.size && this.timer) { this.ct(this.timer); this.timer = null; } }

  run() {                                                 // one loop for everybody: new question, live answers, reveal, end
    if (this.timer || !this.z) return;
    const step = async () => {
      this.timer = null; if (!this.conns.size) return;
      const st = this.state(); let delay = 1500;
      if (st.status === "waiting") { this.all({ t: "wait", starts_in: st.starts_in, n: this.n }); delay = Math.min(15000, Math.max(50, this.start - this.now())); }
      else if (st.status === "live") {
        const q = this.qs[st.idx];
        if (this.sent.idx !== st.idx) {
          this.sent = { idx: st.idx, phase: "answer" };
          for (const s of this.conns) s.answered = this.ans[st.idx].has(s.user.uid) ? st.idx : -1;
          this.all({ t: "q", idx: st.idx, n: this.n, rem: st.rem, q: { id: q.id, q: q.q, options: q.options }, mine: null });
        }
        if (st.phase === "reveal" && this.sent.phase !== "reveal") {
          this.sent.phase = "reveal";
          this.all({ t: "reveal", idx: st.idx, rem: st.rem, correct: q.correct, exp: q.explanation, ...this.agg(st.idx) });
          this.persist(st.idx);
        } else if (st.phase === "answer") {
          const j = JSON.stringify({ t: "agg", idx: st.idx, ...this.agg(st.idx) });
          for (const s of this.conns) if (s.answered === st.idx) this.send(s, j);
        }
        delay = Math.max(50, Math.min(1500, st.nextIn));
      } else {
        for (let i = 0; i < this.n; i++) this.persist(i);
        await Promise.allSettled(this.pending); this.all({ t: "end" }); return;
      }
      this.timer = this.st(step, delay);
    };
    this.timer = this.st(step, 0);
  }
  persist(idx) {                                          // answers go to the database in batches; leaderboards and answer review read them from there
    if (this.persisted.has(idx)) return; this.persisted.add(idx);
    const q = this.qs[idx], rows = [...this.ans[idx].values()].map(a => ({ quiz_id: this.id, question_id: q.id, user_id: a.uid, display_name: a.name, choice: a.c, correct: a.ok, pts: a.pts, ms: a.ms }));
    for (let i = 0; i < rows.length; i += 400) this.pending.push(this.save(rows.slice(i, i + 400)));
  }
  async save(rows, retry = 1) {
    try { await this.rest("live_answers?on_conflict=question_id,user_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(rows) }); }
    catch (e) { if (retry) { await new Promise(r => this.st(r, 1500)); return this.save(rows, retry - 1); } console.log("could not save answers:", e.message); }
  }
}
