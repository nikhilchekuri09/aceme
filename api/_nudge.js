// Pure reminder logic for the server. Dates are 'YYYY-MM-DD' strings (the user's local day).
// Mirrors nudgeFor() in App.js, but works from a plain "today" string so it can run in any timezone.
const DAY = 86400000;
const toUTC = s => { const [y, m, d] = String(s).split('-').map(Number); return (y && m && d) ? Date.UTC(y, m - 1, d) : null; };
const iso = t => new Date(t).toISOString().slice(0, 10);
const mondayOf = t => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;

function goalStats(matches, goal, todayStr) {
  const counts = {};
  matches.forEach(m => {
    const t = toUTC(m.date); if (t == null) return;
    const wk = iso(mondayOf(t));
    counts[wk] = (counts[wk] || 0) + 1;
  });
  const mon = mondayOf(toUTC(todayStr));
  const thisWeek = counts[iso(mon)] || 0;
  let streak = thisWeek >= goal ? 1 : 0;
  for (let i = 1; i < 520; i++) {
    if ((counts[iso(mon - i * 7 * DAY)] || 0) >= goal) streak++; else break;
  }
  return { thisWeek, streak };
}

function nudgeFor(matches, goal, todayStr) {
  if (!Array.isArray(matches) || !matches.length) return null;
  const today = toUTC(todayStr); if (today == null) return null;
  const st = goalStats(matches, goal, todayStr);
  const need = goal - st.thisWeek;
  if (need <= 0) return null;
  const daysLeft = 7 - ((new Date(today).getUTCDay() + 6) % 7);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  let last = null;
  matches.forEach(m => { const t = toUTC(m.date); if (t != null && (last == null || t > last)) last = t; });
  const since = last == null ? 0 : Math.floor((today - last) / DAY);
  if (need >= daysLeft) {
    const head = st.streak > 0 ? `Your ${st.streak}-week streak is on the line` : 'Your weekly goal is slipping';
    return { title: head, text: daysLeft === 1 ? `Last day of the week. ${plural(need, 'session')} to go.` : `${plural(need, 'session')} to go with ${plural(daysLeft, 'day')} left. Log one today.` };
  }
  if (st.streak > 0 && daysLeft <= 3) return { title: `Keep your ${st.streak}-week streak`, text: `${plural(need, 'more session')} by Sunday.` };
  if (since >= 4) return { title: `It's been ${since} days`, text: 'Played lately? Logging takes about 10 seconds.' };
  return null;
}

// "Today" as YYYY-MM-DD in an IANA timezone
function todayIn(tz, now = new Date()) {
  try {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    return p;
  } catch (e) { return iso(now.getTime()); }
}

// Local date, weekday (Mon=0) and hour in an IANA timezone
function localParts(tz, now = new Date()) {
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' });
    const o = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
    return { date: `${o.year}-${o.month}-${o.day}`, weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(o.weekday), hour: Number(o.hour) };
  } catch (e) { return { date: iso(now.getTime()), weekday: (now.getUTCDay() + 6) % 7, hour: now.getUTCHours() }; }
}

// "Did you play?" reminder on the player's chosen days and hour, skipped if they already logged today
function playReminder(matches, remind, parts) {
  if (!remind || !Array.isArray(remind.days) || !remind.days.includes(parts.weekday)) return null;
  if (!Number.isInteger(remind.hour) || remind.hour !== parts.hour) return null;
  if ((matches || []).some(m => m && m.date === parts.date)) return null;
  return { title: 'Did you play today?', text: 'Log it while it is fresh. It takes about 10 seconds.' };
}

module.exports = { nudgeFor, goalStats, todayIn, localParts, playReminder };
