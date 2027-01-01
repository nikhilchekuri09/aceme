// Reminder sender.
//  - /api/remind            : daily (Vercel Cron). Pushes people whose weekly goal or streak is at risk.
//  - /api/remind?mode=play  : hourly (GitHub Actions). Pushes "Did you play today?" on the days and hour each player chose.
const webpush = require('web-push');
const { nudgeFor, todayIn, localParts, playReminder } = require('./_nudge');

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
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!SB_URL || !SERVICE || !pub || !priv) return res.status(500).json({ error: 'Reminders are not configured.' });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', pub, priv);

  try {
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
    return res.status(500).json({ error: 'Reminder run failed.' });
  }
};
