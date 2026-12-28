// Vercel serverless function: the AI coach proxy.
// - Keeps the Anthropic key on the server.
// - Only logged-in users can use it (checked with their Supabase token).
// - Each user gets a daily limit (default 15), counted in Supabase.

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const DAILY_LIMIT = parseInt(process.env.COACH_DAILY_LIMIT || '15', 10);
const SB_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: 'Coach is not configured yet.' });
  if (!SB_URL || !SB_KEY) return res.status(500).json({ error: 'Accounts are not configured yet.' });

  // 1. Must be logged in
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Log in to use the coach.' });

  // 2. Validate the request body
  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body;
  const { system, messages } = body || {};
  if (typeof system !== 'string' || !Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
    return res.status(400).json({ error: 'Bad request.' });
  }
  const clean = messages.map(m => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String((m && m.content) || '').slice(0, 12000),
  }));

  // 3. Count this call against the user's daily limit (atomic, in the database)
  let usage;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/use_coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ max_per_day: DAILY_LIMIT }),
    });
    if (r.status === 401 || r.status === 403) return res.status(401).json({ error: 'Your login expired. Log in again.' });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      console.error('use_coach failed', r.status, t.slice(0, 200));
      return res.status(500).json({ error: 'Coach limit check failed. Make sure the coach-limit SQL was run in Supabase.' });
    }
    usage = await r.json();
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach the account server.' });
  }
  if (!usage || usage.allowed !== true) {
    if (usage && usage.reason === 'limit') {
      return res.status(429).json({ error: `You hit today's limit of ${DAILY_LIMIT} coach messages. It resets tomorrow.` });
    }
    return res.status(401).json({ error: 'Log in to use the coach.' });
  }

  // 4. Ask Claude
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 800, system: system.slice(0, 4000), messages: clean }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'Coach error: ' + ((d && d.error && d.error.message) || r.status) });
    const text = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    return res.status(200).json({ text, used: usage.used, max: usage.max });
  } catch (e) {
    return res.status(502).json({ error: 'Coach is unavailable right now.' });
  }
};

function safeParse(t) { try { return JSON.parse(t); } catch { return null; } }
