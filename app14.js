/* Exam's Target part 15: daily streak */
let STREAK = 0, STREAK_SHOWN = false;
async function bumpStreak() {
  if (!user) return;
  const { data, error } = await sb.rpc("touch_streak"); if (error || !data) return;
  const was = STREAK; STREAK = data.streak;
  if (STREAK > was && STREAK > 1 && !STREAK_SHOWN) { STREAK_SHOWN = true; toast("\uD83D\uDD25 " + STREAK + " day streak! Keep it going."); }
}
const streakBadge = () => STREAK > 0 ? `<span class="streak" title="${STREAK} day streak">\uD83D\uDD25 ${STREAK}</span>` : "";
const _bs14 = bumpStreak; bumpStreak = async function () { await _bs14(); _streakEl(); };

/* show it next to the cart icon, and on the account page */
const _acc14 = account;
account = function () {
  _acc14();
  const box = $(".stats"); if (!box) return;
  box.insertAdjacentHTML("beforeend", `<div class="stat"><b>\uD83D\uDD25 ${STREAK}</b>Day streak</div>`);
};
