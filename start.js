/* Exam's Target part 6/6 */
/* ---- start: runs last, after every part is loaded ---- */
cartBadge();
$("#q").oninput = e => { q = e.target.value; if (["home", "free"].includes(view())) drawGrid(); else location.hash = "#home"; };
window.addEventListener("hashchange", route);
sb.auth.onAuthStateChange((_e, s) => setTimeout(async () => {
  if (_e === "PASSWORD_RECOVERY") location.hash = "#reset";
  const u = s?.user || null, ch = u?.id !== user?.id, f = first;
  user = u; first = false;
  if (f) await Promise.all([loadProducts(), loadCourses()]); else if (ch) await loadCourses();
  if (ch || f) { await loadOwn(); await Promise.all([loadMem(), loadCart(), bumpStreak()]); }
  const nx = user && localStorage.getItem("next");
  if (nx) { localStorage.removeItem("next"); if (location.hash !== nx) { location.hash = nx; return; } }
  if (ch || f) route();
}, 0));
