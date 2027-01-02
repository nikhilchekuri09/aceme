// Reminder sender.
//  - /api/remind            : daily (Vercel Cron). Pushes people whose weekly goal or streak is at risk.
//  - /api/remind?mode=play  : hourly (GitHub Actions). Pushes "Did you play today?" on the days and hour each player chose.

// ---- reminder logic (kept in this file so it is the only one to update) ----
// Pure reminder logic for the server. Dates are 'YYYY-MM-DD' strings (the user's local day).
// Mirrors nudgeFor() in App.js, but works from a plain "today" string so it can run in any timezone.
const DAY = 86400000;
// School calendar: Lewisville ISD 2026-27. [first day, last day, name], inclusive local dates. Update each August.
const BREAKS = [
  ['2026-09-05', '2026-09-07', 'Labor Day'],
  ['2026-10-09', '2026-10-12', 'Fall holiday'],
  ['2026-11-21', '2026-11-29', 'Thanksgiving break'],
  ['2026-12-19', '2027-01-04', 'Winter break'],
  ['2027-01-18', '2027-01-18', 'MLK Day'],
  ['2027-02-15', '2027-02-15', "Presidents' Day"],
  ['2027-03-13', '2027-03-21', 'Spring break'],
  ['2027-05-22', '2027-08-11', 'Summer break'],
];
const breakOn = d => BREAKS.some(b => d >= b[0] && d <= b[1]);
const toUTC = s => { const [y, m, d] = String(s).split('-').map(Number); return (y && m && d) ? Date.UTC(y, m - 1, d) : null; };
const iso = t => new Date(t).toISOString().slice(0, 10);
const mondayOf = t => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
const isBreakWeek = mon => { let n = 0; for (let i = 0; i < 7; i++) if (breakOn(iso(mon + i * DAY))) n++; return n >= 5; };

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
    if (isBreakWeek(mon - i * 7 * DAY)) continue;
    if ((counts[iso(mon - i * 7 * DAY)] || 0) >= goal) streak++; else break;
  }
  return { thisWeek, streak };
}

function nudgeFor(matches, goal, todayStr) {
  if (!Array.isArray(matches) || !matches.length) return null;
  const today = toUTC(todayStr); if (today == null) return null;
  if (breakOn(todayStr) || isBreakWeek(mondayOf(today))) return null;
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
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
    const o = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
    return { date: `${o.year}-${o.month}-${o.day}`, weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(o.weekday), hour: Number(o.hour), minute: Number(o.minute) };
  } catch (e) { return { date: iso(now.getTime()), weekday: (now.getUTCDay() + 6) % 7, hour: now.getUTCHours(), minute: now.getUTCMinutes() }; }
}

// "Did you play?" reminder on the player's chosen days and hour, skipped if they already logged today
function playReminder(matches, remind, parts) {
  if (breakOn(parts.date)) return null;
  const r = remind || {};
  // Every school day (Mon to Fri, outside breaks) gets the reminder, plus any extra days the player picked.
  const schoolDay = parts.weekday <= 4;
  const picked = Array.isArray(r.days) && r.days.includes(parts.weekday);
  if (!schoolDay && !picked) return null;
  // Target time in minutes after midnight. Default 4:15 PM (team practice lets out at 4).
  const target = Number.isInteger(r.hour) ? r.hour * 60 + (Number.isInteger(r.min) ? r.min : 0) : 16 * 60 + 15;
  const now = parts.hour * 60 + (parts.minute || 0);
  // The job runs at :02, :17, :32 and :47, so each 15 minute window holds exactly one run. That run can start up to about 13 minutes late.
  if (now < target || now >= target + 15) return null;
  if ((matches || []).some(m => m && m.date === parts.date)) return null;
  return { title: 'Did you play today?', text: 'Log it while it is fresh. It takes about 10 seconds.' };
}


// ---- handler ----
const SB_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

async function sb(path, opts = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: SERVICE, ...(SERVICE.startsWith('eyJ') ? { Authorization: `Bearer ${SERVICE}` } : {}), 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!r.ok) throw new Error(`Supabase ${r.status} on ${path.split('?')[0]}`);
  return opts.method === 'DELETE' ? null : r.json();
}

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Not allowed.' });
  const clean = v => String(v || '').trim().replace(/^["']|["']$/g, '');
  const pub = clean(process.env.VAPID_PUBLIC_KEY), priv = clean(process.env.VAPID_PRIVATE_KEY);
  if (!SB_URL || !SERVICE || !pub || !priv) return res.status(500).json({ error: 'Reminders are not configured.' });

  try {
    let subj = clean(process.env.VAPID_SUBJECT) || 'mailto:admin@example.com';
    if (!/^(mailto:|https?:)/i.test(subj)) subj = 'mailto:' + subj;
    const wpMod = await import('web-push');
    const webpush = wpMod.default || wpMod;
    webpush.setVapidDetails(subj, pub, priv);
    const subs = await sb('push_subs?select=endpoint,user_id,sub,tz');
    if (!subs.length) return res.status(200).json({ checked: 0, sent: 0 });
    const ids = [...new Set(subs.map(s => s.user_id))];
    const rows = await sb(`user_data?select=user_id,matches,profile&user_id=in.(${ids.join(',')})`);
    const byUser = Object.fromEntries(rows.map(r => [r.user_id, r]));

    const play = ((req.query && req.query.mode) || new URL(req.url || '/', 'http://x').searchParams.get('mode')) === 'play';
    let sent = 0, removed = 0, failed = 0;
    for (const s of subs) {
      const u = byUser[s.user_id]; if (!u) continue;
      const goal = (u.profile && u.profile.weeklyGoal) || 3;
      const nudge = play
        ? playReminder(u.matches || [], u.profile && u.profile.remind, localParts(s.tz))
        : nudgeFor(u.matches || [], goal, todayIn(s.tz));
      if (!nudge) continue;
      try {
        const payload = play ? { title: nudge.title, body: nudge.text, url: '/?log=1', tag: 'aceme-play' } : { title: nudge.title, body: nudge.text, url: '/' };
        await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: play ? 60 * 60 * 3 : 60 * 60 * 12 });
        sent++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) {
          await sb(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE' }).catch(() => {});
          removed++;
        } else failed++;
      }
    }
    return res.status(200).json({ checked: subs.length, sent, removed, failed });
  } catch (e) {
    return res.status(500).json({ error: 'Reminder run failed: ' + (e && e.message ? e.message : String(e)) });
  }
};
