/**
 * AceME — Tennis Performance Tracker (Expo, runs on web, iOS and Android)
 *
 * Config (all optional) via environment variables, see README.md:
 *   EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY
 *     -> real accounts stored in Supabase. If missing, accounts are stored
 *        only in the user's own browser/device (fine for demos).
 *   EXPO_PUBLIC_API_URL
 *     -> base URL of the AI proxy (default: same site, /api/coach).
 *
 * No secret keys live in this file. The Anthropic key stays on the server
 * in api/coach.js.
 */

import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, StyleSheet, Dimensions,
  Animated, FlatList, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import Svg, { Polygon, Polyline, Line, Circle, Path, Text as SvgText } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';


// ─── Config ───────────────────────────────────────────────────────────────────
const SUPABASE_URL      = process.env.EXPO_PUBLIC_SUPABASE_URL      || '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const API_BASE          = process.env.EXPO_PUBLIC_API_URL           || '';
const USE_SUPABASE      = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

// True when the page was opened from a password-reset email link
const RECOVERY_IN_URL = Platform.OS === 'web' && typeof window !== 'undefined'
  && /type=recovery/.test((window.location.hash || '') + (window.location.search || ''));

const supabase = USE_SUPABASE
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage:            AsyncStorage,
        autoRefreshToken:   true,
        persistSession:     true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;

// ─── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg:         '#F4F6F9', surface:    '#FFFFFF', card:    '#FFFFFF',
  border:     '#E2E8F0', borderHi:   '#0F1B2D', inputBorder: '#E2E8F0',
  ink:        '#0F1B2D',
  accent:     '#1D56B0', accentSoft: '#2F6FD0', accentGlow: 'rgba(29,86,176,0.10)',
  ball:       '#E4F84A',
  text:       '#0F1B2D', textSoft:   '#2C3E57', muted:   '#4A5B73',
  danger:     '#C62828', warn:       '#B45309', info:    '#0E7490', purple: '#6D28D9',
};
// Headline font (loaded on web in App below)
const HEAD = Platform.OS === 'web' ? "'Space Grotesk', system-ui, sans-serif" : undefined;

// Landing, login and the log form stay in a narrow centred column; the signed-in app widens on desktop
const MAX_W = 430;
const SW = Math.min(Dimensions.get('window').width, MAX_W);
const WIDE_W = 1024;   // max width of the signed-in app on desktop
const BREAK = 768;     // desktop breakpoint
const WRAP = { width: '100%', maxWidth: WIDE_W, alignSelf: 'center' };
const SHADOW = Platform.select({
  web: { boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' },
  default: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 1 },
});
function useDesk() { return useWindowDimensions().width >= BREAK; }

// ─── Sound + haptic feedback (Web Audio + Vibration API, no audio files) ──────
// One lazily created AudioContext, unlocked on the first tap so iOS Safari allows audio.
// Note: iOS Safari does not support navigator.vibrate, so iPhones get the sound only.
const fx = (() => {
  const KEY = 'aceme_sound_v1';
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  let ctx = null;
  let enabled = true;
  const subs = new Set();
  try { if (web && window.localStorage.getItem(KEY) === '0') enabled = false; } catch (e) {}

  function audio() {
    if (!web) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function unlock() {
    const c = audio(); if (!c) return;
    try { const b = c.createBuffer(1, 1, 22050); const src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); } catch (e) {}
  }
  // one oscillator note with a fast attack and exponential decay
  function note(c, { freq, at = 0, dur = 0.12, type = 'sine', gain = 0.15, endFreq }) {
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function buzz(p) { try { if (web && navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function play(fn, vib) {
    if (!enabled) return;
    buzz(vib);
    const c = audio(); if (!c) return;
    try { fn(c); } catch (e) {}
  }
  return {
    get enabled() { return enabled; },
    unlock,
    // crisp 12ms soft click: a short triangle blip plus a hint of noise
    tap() {
      play(c => {
        note(c, { freq: 1500, dur: 0.012, type: 'triangle', gain: 0.15, endFreq: 900 });
        const n = Math.floor(c.sampleRate * 0.008), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = buf; g.gain.value = 0.04; src.connect(g); g.connect(c.destination); src.start();
      }, 8);
    },
    // warm rising two-note chime, C5 then G5
    success() {
      play(c => {
        note(c, { freq: 523.25, at: 0,    dur: 0.18, type: 'sine', gain: 0.15 });
        note(c, { freq: 783.99, at: 0.09, dur: 0.22, type: 'sine', gain: 0.15 });
      }, [15, 40, 20]);
    },
    // soft pop/ping
    aiReady() {
      play(c => { note(c, { freq: 1175, dur: 0.16, type: 'sine', gain: 0.12, endFreq: 880 }); }, 12);
    },
    toggle() {
      enabled = !enabled;
      try { window.localStorage.setItem(KEY, enabled ? '1' : '0'); } catch (e) {}
      subs.forEach(f => f(enabled));
      if (enabled) { unlock(); this.tap(); }
    },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
})();
function useSound() {
  const [on, setOn] = useState(fx.enabled);
  useEffect(() => fx.subscribe(setOn), []);
  return [on, () => fx.toggle()];
}

/** Lays children side by side on desktop (equal widths), stacked on phones */
function Row({ desk, gap = 20, children }) {
  const kids = React.Children.toArray(children).filter(Boolean);
  if (!desk || kids.length < 2) return <>{kids}</>;
  return (
    <View style={{ flexDirection: 'row', gap, alignItems: 'stretch' }}>
      {kids.map((k, i) => React.cloneElement(k, { key: i, style: [k.props.style, { flex: 1, minWidth: 0 }] }))}
    </View>
  );
}


// ─── Weekly goal + streak helpers (weeks run Monday to Sunday, local time) ───
function localISO(d) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function parseISO(str) {
  const m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
// School calendar: Lewisville ISD 2026-27. Each entry is [first day, last day, name], inclusive, local dates.
// Weekends next to a break are included. Update this list each August.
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
function breakOn(iso) {
  for (const b of BREAKS) if (iso >= b[0] && iso <= b[1]) return { from: b[0], to: b[1], label: b[2] };
  return null;
}
// A week (Mon to Sun) is a break week when 5 or more of its days are off. Break weeks never cost you a streak.
function breakWeek(mon) {
  let n = 0, hit = null;
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon); d.setDate(d.getDate() + i);
    const b = breakOn(localISO(d));
    if (b) { n++; hit = hit || b; }
  }
  return n >= 5 ? hit : null;
}
function resumeLabel(b) {
  if (!b || b.label === 'Summer break') return null;
  const d = parseISO(b.to); d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}
function goalStats(matches, goal, now = new Date()) {
  const counts = {};
  const dayHit = {};
  matches.forEach(m => {
    const d = parseISO(m.date); if (!d) return;
    const wk = localISO(mondayOf(d));
    counts[wk] = (counts[wk] || 0) + 1;
    dayHit[localISO(d)] = true;
  });
  const thisMon = mondayOf(now);
  const thisWeek = counts[localISO(thisMon)] || 0;
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = new Date(thisMon); d.setDate(d.getDate() + i);
    return !!dayHit[localISO(d)];
  });
  let streak = 0;
  const cur = new Date(thisMon);
  if (thisWeek >= goal) streak++;
  for (let i = 0; i < 520; i++) {
    cur.setDate(cur.getDate() - 7);
    if (breakWeek(cur)) continue;
    if ((counts[localISO(cur)] || 0) >= goal) streak++; else break;
  }
  return { thisWeek, days, streak, breakWeek: breakWeek(thisMon) };
}

// Is the weekly goal or streak at risk? Returns { title, text } or null.
function nudgeFor(matches, goal, now = new Date()) {
  if (!matches.length) return null;
  if (breakOn(localISO(now)) || breakWeek(mondayOf(now))) return null;
  const st = goalStats(matches, goal, now);
  const need = goal - st.thisWeek;
  if (need <= 0) return null;
  const dayIdx = (now.getDay() + 6) % 7;          // Mon = 0
  const daysLeft = 7 - dayIdx;                    // includes today
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  let last = null;
  matches.forEach(m => { const d = parseISO(m.date); if (d && (!last || d > last)) last = d; });
  const since = last ? Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - last) / 86400000) : 0;
  if (need >= daysLeft) {
    const head = st.streak > 0 ? `Your ${st.streak}-week streak is on the line` : 'Your weekly goal is slipping';
    return { title: head, text: daysLeft === 1 ? `Last day of the week. ${plural(need, 'session')} to go.` : `${plural(need, 'session')} to go with ${plural(daysLeft, 'day')} left. Log one today.` };
  }
  if (st.streak > 0 && daysLeft <= 3) return { title: `Keep your ${st.streak}-week streak`, text: `${plural(need, 'more session')} by Sunday.` };
  if (since >= 4) return { title: `It's been ${since} days`, text: 'Played lately? Logging takes about 10 seconds.' };
  return null;
}

// ─── Static data ──────────────────────────────────────────────────────────────
const SURFACES = [
  { label: 'Outdoor Hard', value: 'Outdoor Hard' },
  { label: 'Indoor Hard',  value: 'Indoor Hard'  },
];
const SC = { 'Outdoor Hard': C.info, 'Indoor Hard': C.accent };

const MATCH_FORMATS = [
  { value: 'standard',  label: 'Standard Sets',    desc: 'Best of 3 sets' },
  { value: 'short',     label: 'Short Sets',        desc: 'First to 4 games' },
  { value: 'pro',       label: 'Pro Set',           desc: 'First to 8 games' },
  { value: 'tiebreak',  label: 'Match Tiebreak',    desc: '10-point tiebreak' },
  { value: 'champions', label: 'Champions',         desc: 'No-ad / super TB' },
];

const PRACTICE_FOCUSES = [
  { value: 'serve',        label: 'Serve'        },
  { value: 'return',       label: 'Return'       },
  { value: 'groundstroke', label: 'Groundstrokes'},
  { value: 'net',          label: 'Net Play'     },
  { value: 'movement',     label: 'Movement'     },
  { value: 'mental',       label: 'Mental'       },
  { value: 'match-play',   label: 'Match Play'   },
  { value: 'fitness',      label: 'Fitness'      },
];

const SKILL_LABELS = {
  1:'Beginner',2:'Beginner',3:'Learning',4:'Learning',5:'Recreational',
  6:'Club Player',7:'Competitive',8:'Advanced',9:'Semi-Pro',10:'Professional',
};

const DEMO_MATCHES = [
  { sessionType:'match',date:'2025-03-20',opponent:'R. Martinez',surface:'Outdoor Hard',format:'standard',result:'W',score:'6-4, 7-5',gamesWon:13,gamesLost:9,breakPointsWon:4,netPointsWon:8,winners:24,errors:18,aces:8,dfs:2,firstServe:68,mood:'Great',utr:'7.2',perfScore:66 },
  { sessionType:'practice',date:'2025-03-18',practiceDuration:75,practiceIntensity:'High',practiceFocus:['serve','groundstroke'],practiceDrillsCompleted:6,practiceRalliesHit:320,practiceFirstServesMade:42,practiceFirstServesAttempted:60,practiceNotes:'Kick serve toss',mood:'Good',opponent:'',surface:'Outdoor Hard',result:'',score:'',aces:0,dfs:0,firstServe:0,winners:0,errors:0,utr:'',format:'standard',perfScore:null },
  { sessionType:'match',date:'2025-03-14',opponent:'J. Chen',surface:'Indoor Hard',format:'standard',result:'L',score:'4-6, 5-7',gamesWon:9,gamesLost:13,breakPointsWon:1,netPointsWon:3,winners:15,errors:27,aces:3,dfs:4,firstServe:55,mood:'Tired',utr:'8.1',perfScore:25 },
  { sessionType:'match',date:'2025-03-10',opponent:'M. Torres',surface:'Outdoor Hard',format:'short',result:'W',score:'4-2, 4-3',gamesWon:8,gamesLost:5,breakPointsWon:3,netPointsWon:6,winners:18,errors:12,aces:5,dfs:1,firstServe:70,mood:'Good',utr:'7.0',perfScore:58 },
  { sessionType:'match',date:'2025-03-08',opponent:'T. Brooks',surface:'Outdoor Hard',format:'standard',result:'W',score:'7-6, 3-6, 6-3',gamesWon:19,gamesLost:15,breakPointsWon:5,netPointsWon:11,winners:31,errors:22,aces:12,dfs:1,firstServe:72,mood:'Good',utr:'6.9',perfScore:62 },
  { sessionType:'match',date:'2025-02-28',opponent:'A. Kowalski',surface:'Indoor Hard',format:'champions',result:'W',score:'6-3, 6-4',gamesWon:12,gamesLost:7,breakPointsWon:4,netPointsWon:9,winners:28,errors:14,aces:10,dfs:2,firstServe:74,mood:'Great',utr:'7.5',perfScore:74 },
];

// ─── Data layer: Supabase when configured, otherwise this browser/device only ─
const LS_USERS   = 'aceme_users_v1';
const LS_SESSION = 'aceme_session_v1';

function hashPw(pw) {            // local-only mode; not real security
  let h = 5381;
  for (let i = 0; i < pw.length; i++) h = ((h << 5) + h + pw.charCodeAt(i)) | 0;
  return String(h);
}
async function readUsers() {
  try { return JSON.parse((await AsyncStorage.getItem(LS_USERS)) || '{}'); } catch { return {}; }
}
async function writeUsers(u) { await AsyncStorage.setItem(LS_USERS, JSON.stringify(u)); }

const localDb = {
  signUp: async (email, name, password) => {
    const users = await readUsers();
    if (users[email]) throw new Error('An account with that email already exists.');
    users[email] = { name, pw: hashPw(password), matches: [], profile: {} };
    await writeUsers(users);
    await AsyncStorage.setItem(LS_SESSION, email);
    return { email, name, matches: [] };
  },
  signIn: async (email, password) => {
    const users = await readUsers();
    const u = users[email];
    if (!u || u.pw !== hashPw(password)) throw new Error('Wrong email or password.');
    await AsyncStorage.setItem(LS_SESSION, email);
    return { email, name: u.name, matches: u.matches || [], profile: u.profile || {} };
  },
  getSession: async () => {
    const email = await AsyncStorage.getItem(LS_SESSION);
    if (!email) return null;
    const u = (await readUsers())[email];
    if (!u) return null;
    return { email, name: u.name, matches: u.matches || [], profile: u.profile || {} };
  },
  saveMatches: async (matches) => {
    const email = await AsyncStorage.getItem(LS_SESSION);
    if (!email) return;
    const users = await readUsers();
    if (users[email]) { users[email].matches = matches; await writeUsers(users); }
  },
  saveProfile: async (profile) => {
    const email = await AsyncStorage.getItem(LS_SESSION);
    if (!email) return;
    const users = await readUsers();
    if (users[email]) { users[email].profile = profile; await writeUsers(users); }
  },
  signOut: async () => { await AsyncStorage.removeItem(LS_SESSION); },
  sendReset: async () => { throw new Error('Password reset needs an online account.'); },
  updatePassword: async () => { throw new Error('Password reset needs an online account.'); },
  getToken: async () => null,
};

const supaDb = {
  signUp: async (email, name, password) => {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
    if (error) throw new Error(error.message);
    if (!data.session) {
      throw new Error('Check your email to confirm your account, then log in.');
    }
    await supabase.from('user_data').upsert({ user_id: data.user.id, name, matches: [], profile: {} });
    return { email, name, matches: [] };
  },
  signIn: async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    const name = data.user.user_metadata?.name || email;
    const { data: ud } = await supabase.from('user_data').select('matches, profile').eq('user_id', data.user.id).maybeSingle();
    return { email, name, matches: ud?.matches || [], profile: ud?.profile || {} };
  },
  getSession: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const user = data.session.user;
    const name = user.user_metadata?.name || user.email;
    const { data: ud } = await supabase.from('user_data').select('matches, profile').eq('user_id', user.id).maybeSingle();
    return { email: user.email, name, matches: ud?.matches || [], profile: ud?.profile || {} };
  },
  saveMatches: async (matches) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('user_data')
      .upsert({ user_id: user.id, matches, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  },
  saveProfile: async (profile) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('user_data')
      .upsert({ user_id: user.id, profile, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  },
  signOut: async () => {
    try { await push.forgetThisDevice(); } catch (e) {}
    await supabase.auth.signOut();
  },
  savePushSub: async (sub, tz) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Log in first.');
    const { error } = await supabase.from('push_subs').upsert({ endpoint: sub.endpoint, user_id: user.id, sub, tz });
    if (error) throw new Error('Could not save your reminder settings. Try again.');
  },
  removePushSub: async (endpoint) => { await supabase.from('push_subs').delete().eq('endpoint', endpoint); },
  sendReset: async (email) => {
    const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw new Error(error.message);
  },
  updatePassword: async (password) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error('This reset link has expired. Request a new one.');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(error.message);
  },
  getToken: async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  },
};

const db = USE_SUPABASE ? supaDb : localDb;

function calcScore(m) {
  if (m.sessionType === 'practice') return null;
  const { firstServe: s = 0, winners: w = 0, errors: e = 0 } = m;
  if (!s && !w && !e) return null;
  return Math.max(1, Math.min(100,
    Math.round((s / 75) * 40) + Math.round((w / 20) * 35) - Math.round((e / 25) * 35) + 20,
  ));
}
// Average of a stat across only the matches that have stats (quick-logged ones have none)
function statAvg(ms, k) {
  const st = ms.filter(m => m.perfScore != null);
  return st.length ? st.reduce((t, m) => t + (m[k] || 0), 0) / st.length : 0;
}
function scoreLabel(s) {
  if (s >= 90) return { label: 'Elite',             color: C.accent  };
  if (s >= 75) return { label: 'Strong',            color: C.info    };
  if (s >= 60) return { label: 'Average',           color: C.warn    };
  return              { label: 'Needs Improvement', color: C.danger  };
}

// Calls our own server (api/coach.js), which holds the Anthropic key.
// The server checks the logged-in user's token and enforces a daily limit.
async function callAI(system, messages) {
  const token = await db.getToken();
  if (!token) throw new Error('Log in to use the coach.');
  const res = await fetch(`${API_BASE}/api/coach`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ system, messages }),
  });
  let d;
  try { d = await res.json(); } catch { throw new Error('Coach is unavailable right now.'); }
  if (!res.ok || d.error) throw new Error(d.error || 'Coach is unavailable right now.');
  return d.text || 'No response.';
}

// Demo mode never calls the AI (so strangers cannot spend your credit)
const DEMO_ANALYSIS = `**Insights**
- **Serve drives results:** 68% or better first serves in all four wins, only 55% in the loss.
- **Errors decide close ones:** wins came with 22 errors or fewer. The loss had 27.
- **Solid attacking base:** you average 23 winners a match.

**Key Weakness**
- **Second-serve pressure:** when first serve % drops below 60, errors climb and points slip away.

**Training Drills**
- **Serve plus one:** 40 serves, attack the first ball. 4 sets of 10.
- **Target serving:** 30 serves to the T and 30 wide, track makes.
- **Error cap rallies:** cross-court rally to 20 balls with 5 errors max. 6 rounds.

**Want this for your own matches?**
- Create a free account and your coach analyzes your real matches.`;

const DEMO_CHAT = {
  tech: `**Demo reply**
- In this sample data, first serve % is the strongest predictor of winning.
- Create a free account to chat with this coach about your real matches.`,
  moti: `**Demo reply**
- This sample record is 4 wins and 1 loss. That is a great trend to build on.
- Create a free account and ask your coach anything about your real game.`,
};


/** Tennis ball logo mark */
// Line icons, one consistent style (24 grid, 2px round strokes)
const ICONS = {
  plus:         { d: ['M12 5v14M5 12h14'] },
  check:        { d: ['M5 12.5l4.5 4.5L19 7'] },
  arrowUp:      { d: ['M12 19V5M6 11l6-6 6 6'] },
  arrowDown:    { d: ['M12 5v14M6 13l6 6 6-6'] },
  chevronRight: { d: ['M9 6l6 6-6 6'] },
  chevronLeft:  { d: ['M15 6l-6 6 6 6'] },
  chevronUp:    { d: ['M6 15l6-6 6 6'] },
  chevronDown:  { d: ['M6 9l6 6 6-6'] },
  share:        { d: ['M12 15V4M7 9l5-5 5 5', 'M5 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5'] },
  list:         { d: ['M4 6h16M4 12h16M4 18h10'] },
  chart:        { d: ['M5 20v-9M12 20V5M19 20v-6'] },
  bolt:         { d: ['M13 2L4 14h7l-1 8 9-12h-7z'] },
  bell:         { d: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'] },
  flag:         { d: ['M5 21V4M5 4h12l-2.5 4L17 12H5'] },
  sparkle:      { d: ['M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z'] },
  chat:         { d: ['M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z'] },
  pin:          { d: ['M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z', 'M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'] },
  volume2:      { d: ['M11 5L6 9H2v6h4l5 4z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M18.5 5.5a9 9 0 0 1 0 13'] },
  volumeX:      { d: ['M11 5L6 9H2v6h4l5 4z', 'M22 9l-6 6M16 9l6 6'] },
};
function Icon({ name, size = 20, color = C.ink, stroke = 2 }) {
  const ic = ICONS[name]; if (!ic) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {ic.d.map((d, i) => <Path key={i} d={d} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />)}
    </Svg>
  );
}

function BallMark({ size = 32 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Circle cx="16" cy="16" r="14" fill={C.ball} stroke={C.ink} strokeWidth="2" />
      <Path d="M5.5 9.5c6 3.2 6 9.8 0 13" stroke={C.ink} strokeWidth="2" fill="none" strokeLinecap="round" />
      <Path d="M26.5 9.5c-6 3.2-6 9.8 0 13" stroke={C.ink} strokeWidth="2" fill="none" strokeLinecap="round" />
    </Svg>
  );
}

/** Court-line decoration for blue hero panels */
function CourtLines({ inset = 12 }) {
  return (
    <>
      <View pointerEvents="none" style={{ position: 'absolute', left: inset, right: inset, top: inset, bottom: inset, borderWidth: 2, borderColor: 'rgba(255,255,255,0.28)', borderRadius: 10 }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: inset, bottom: inset, width: 2, marginLeft: -1, backgroundColor: 'rgba(255,255,255,0.28)' }} />
    </>
  );
}

// ─── Reusable UI components ───────────────────────────────────────────────────

/** +/− counter */
function Stepper({ label, value, onChange, min = 0, max = 999, unit = '' }) {
  const clamp = n => Math.min(max, Math.max(min, n));
  return (
    <View>
      {label && <Text style={s.label}>{label}</Text>}
      <View style={s.stepperRow}>
        <TouchableOpacity style={s.stepBtn} onPress={() => { fx.tap(); onChange(clamp(value - 1)); }}>
          <Text style={s.stepBtnText}>−</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <TextInput
            value={String(value)}
            keyboardType="number-pad"
            selectTextOnFocus
            onChangeText={t => { const d = t.replace(/\D/g, ''); onChange(d === '' ? min : clamp(parseInt(d, 10))); }}
            style={[{ width: Math.max(30, String(value).length * 11 + 10), textAlign: 'center', fontSize: 16, fontWeight: '800', color: C.text, padding: 0 }, Platform.OS === 'web' ? { outlineStyle: 'none' } : null]}
          />
          {unit ? <Text style={{ fontSize: 14, fontWeight: '800', color: C.text }}>{unit}</Text> : null}
        </View>
        <TouchableOpacity style={s.stepBtn} onPress={() => { fx.tap(); onChange(clamp(value + 1)); }}>
          <Text style={s.stepBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/** Thin progress bar */
function Bar({ value, max = 100, color = C.accent }) {
  return (
    <View style={s.barBg}>
      <View style={[s.barFill, { width: `${Math.min(100, (value / max) * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

/** Metric card */
function StatCard({ label, value, sub, color = C.accent, icon }) {
  return (
    <View style={s.statCard}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={s.statLabel}>{label}</Text>
          <Text style={[s.statValue, { color }]}>{value}</Text>
          {sub ? <Text style={s.statSub}>{sub}</Text> : null}
        </View>
        {icon ? <Text style={{ fontSize: 20, opacity: 0.7 }}>{icon}</Text> : null}
      </View>
    </View>
  );
}

/** SVG Radar Chart */
function RadarChart({ data, size = Math.min(SW - 80, 240) }) {
  const keys  = Object.keys(data);
  const n     = keys.length;
  const cx    = size / 2;
  const cy    = size / 2;
  const r     = size * 0.31;
  const ang   = i => (i * 2 * Math.PI) / n - Math.PI / 2;
  const pt    = (i, p) => [cx + r * p * Math.cos(ang(i)), cy + r * p * Math.sin(ang(i))];
  const poly  = keys.map((k, i) => pt(i, data[k] / 100));
  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <Svg width={size} height={size} overflow="visible">
      {rings.map(g => (
        <Polygon
          key={g}
          points={keys.map((_, i) => pt(i, g).join(',')).join(' ')}
          fill="none" stroke={C.border} strokeWidth="1"
        />
      ))}
      {keys.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <Line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={C.border} strokeWidth="1" />;
      })}
      <Polygon
        points={poly.map(p => p.join(',')).join(' ')}
        fill="rgba(29,86,176,0.14)" stroke={C.accent} strokeWidth="2.5"
      />
      {poly.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r="4" fill={C.accent} />)}
      {keys.map((k, i) => {
        const [x, y] = pt(i, 1.28);
        return (
          <SvgText key={i} x={x} y={y} textAnchor="middle" fill={C.muted} fontSize="9" fontWeight="600">
            {k}
          </SvgText>
        );
      })}
    </Svg>
  );
}

/** Streaming-style coach message renderer */
const TONES = {
  amber:   { bg: '#FFFBEB', border: '#FDE68A', head: '#B45309' },
  blue:    { bg: '#EFF6FF', border: '#BFDBFE', head: '#1D56B0' },
  neutral: { bg: '#F8FAFC', border: '#E2E8F0', head: '#1D56B0' },
};
const toneFor = title => /weak|problem|fix|issue/i.test(title) ? TONES.amber : /drill|train|practice|plan/i.test(title) ? TONES.blue : TONES.neutral;
const stripMd = t => t.replace(/\*\*/g, '');
// Splits "**Lead-in:** rest" (or "Lead-in: rest") so the lead-in can be shown bold
function splitLead(p) {
  let m = p.match(/^\*\*(.+?)\*\*[:\s]*(.*)$/);
  if (m) return { lead: m[1].replace(/[:.\s]+$/, ''), rest: m[2] };
  m = p.match(/^([^:*]{3,44}):\s+(.+)$/);
  if (m) return { lead: m[1], rest: m[2] };
  return { lead: null, rest: p };
}

function CoachMsg({ text, animate = false, report = false }) {
  const desk = useDesk();
  const [shown, setShown] = useState(animate ? 0 : text.length);

  useEffect(() => {
    if (!animate) { setShown(text.length); return; }
    setShown(0);
    let i = 0;
    const id = setInterval(() => { i += 4; setShown(i); if (i >= text.length) clearInterval(id); }, 10);
    return () => clearInterval(id);
  }, [text, animate]);

  const raw   = text.slice(0, shown);
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  const sections = [];
  let cur = null;
  for (const line of lines) {
    if (/^\*\*(.+)\*\*$/.test(line)) { if (cur) sections.push(cur); cur = { title: stripMd(line), points: [] }; }
    else if (/^([-•]|\d+\.)\s/.test(line)) { if (!cur) cur = { title: null, points: [] }; cur.points.push(line.replace(/^([-•]|\d+\.)\s+/, '')); }
    else if (line) { if (!cur) cur = { title: null, points: [] }; cur.points.push(line); }
  }
  if (cur) sections.push(cur);

  // Report view: each section is its own tinted callout, bullets lead with a bold phrase
  if (report) {
    return (
      <View style={{ flexDirection: desk ? 'row' : 'column', flexWrap: desk ? 'wrap' : 'nowrap', gap: 12 }}>
        {sections.map((sec, si) => {
          const t = sec.title ? toneFor(sec.title) : null;
          return (
            <View key={si} style={[
              t ? { backgroundColor: t.bg, borderColor: t.border, borderWidth: 1, borderRadius: 14, padding: 16 } : null,
              desk ? { flexGrow: 1, flexBasis: 260, minWidth: 0 } : null,
            ]}>
              {sec.title && (
                <Text style={{ fontSize: 11, color: t.head, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 }}>{sec.title}</Text>
              )}
              {sec.points.map((pt, pi) => {
                const { lead, rest } = splitLead(pt);
                return (
                  <View key={pi} style={{ flexDirection: 'row', gap: 8, marginBottom: pi === sec.points.length - 1 ? 0 : 10 }}>
                    <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: t ? t.head : C.accent, marginTop: 7, flexShrink: 0 }} />
                    <Text style={{ fontSize: 13, color: C.text, lineHeight: 20, flex: 1 }}>
                      {lead ? <Text style={{ fontWeight: '800', color: C.ink }}>{stripMd(lead)}: </Text> : null}{stripMd(rest)}
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <View>
      {sections.map((sec, si) => (
        <View key={si} style={{ marginBottom: sec.title ? 16 : 0 }}>
          {sec.title && (
            <Text style={{ fontSize: 10, color: C.accent, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
              {sec.title}
            </Text>
          )}
          {sec.points.map((pt, pi) => (
            <View key={pi} style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: C.accent, marginTop: 6, flexShrink: 0 }} />
              <Text style={{ fontSize: 13, color: C.text, lineHeight: 20, flex: 1 }}>{stripMd(pt)}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Labelled text input */
function Field({ label, style: extraStyle, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      {label && <Text style={s.label}>{label}</Text>}
      <TextInput
        style={[s.input, focused && s.inputFocused, extraStyle]}
        placeholderTextColor={C.muted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...props}
      />
    </View>
  );
}

/** Primary / secondary / ghost button */
function Btn({ label, onPress, variant = 'primary', disabled, style: extraStyle, textStyle, icon }) {
  const vs = { primary: s.btnPrimary, secondary: s.btnSecondary, ghost: s.btnGhost };
  const ts = { primary: s.btnPrimaryText, secondary: s.btnSecondaryText, ghost: s.btnGhostText };
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} style={[vs[variant], disabled && { opacity: 0.4 }, extraStyle]}>
      {icon ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name={icon} size={18} color={StyleSheet.flatten(ts[variant]).color} />
          <Text style={[ts[variant], textStyle]}>{label}</Text>
        </View>
      ) : <Text style={[ts[variant], textStyle]}>{label}</Text>}
    </TouchableOpacity>
  );
}

/** Card wrapper */
function Card({ children, style: extraStyle }) {
  return <View style={[s.card, extraStyle]}>{children}</View>;
}

/** Section header label */
function SectionLabel({ children }) {
  return <Text style={{ fontSize: 10, color: C.muted, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 }}>{children}</Text>;
}

// ─── Bottom Tab Bar ───────────────────────────────────────────────────────────
const TABS = [
  { id: 'dashboard', label: 'Home' },
  { id: 'history',   label: 'History' },
  { id: 'coach',     label: 'Coach' },
  { id: 'chat',      label: 'Chat' },
];

function TabIcon({ id, color }) {
  const d = {
    dashboard: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    history:   'M4 6h16M4 12h16M4 18h10',
    coach:     'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z',
    chat:      'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  }[id];
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function TabBar({ active, onSelect }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.tabBar, { marginBottom: Math.max(insets.bottom, 12) }]}>
      {TABS.map(t => {
        const on = active === t.id;
        return (
          <TouchableOpacity
            key={t.id}
            accessibilityLabel={t.label}
            style={[s.tabItem, on && { backgroundColor: C.ball }]}
            onPress={() => { if (t.id !== active) fx.tap(); onSelect(t.id); }}
          >
            <TabIcon id={t.id} color={on ? C.ink : '#D5DEEA'} />
            {on && <Text style={s.tabLabel}>{t.label}</Text>}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** One-tap mute for sound and haptics */
function SoundToggle() {
  const [on, toggle] = useSound();
  return (
    <TouchableOpacity onPress={toggle} accessibilityLabel={on ? 'Mute sounds' : 'Unmute sounds'} accessibilityRole="button"
      style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', ...SHADOW }}>
      <Icon name={on ? 'volume2' : 'volumeX'} size={18} color={on ? C.ink : C.muted} />
    </TouchableOpacity>
  );
}

/** Desktop navigation that lives in the top bar */
function TopNav({ active, onSelect }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {TABS.map(t => {
        const on = active === t.id;
        return (
          <TouchableOpacity key={t.id} accessibilityLabel={t.label} onPress={() => { if (t.id !== active) fx.tap(); onSelect(t.id); }} style={[s.topNavItem, on && { backgroundColor: C.ball }]}>
            <TabIcon id={t.id} color={on ? C.ink : C.textSoft} />
            <Text style={[s.topNavText, { color: on ? C.ink : C.textSoft }]}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── Screen: Loading ──────────────────────────────────────────────────────────
function LoadingScreen() {
  return (
    <View style={[s.fill, s.center]}>
      <View style={{ marginBottom: 12 }}><BallMark size={56} /></View>
      <Text style={[s.brandText, { fontSize: 28 }]}>AceME</Text>
    </View>
  );
}

// ─── Screen: Landing ──────────────────────────────────────────────────────────
function LandingScreen({ onGetStarted, onDemo }) {
  const { height } = useWindowDimensions();
  const desk = useDesk();
  const compact = height < 760;
  const features = [
    { label: 'Log matches',   desc: 'Result, score, opponent. About 10 seconds.' },
    { label: 'Your stats',    desc: 'Win rate, 1st serve %, and a skill chart.' },
    { label: 'Two coaches',   desc: 'One technical, one motivational. Both read your history.' },
    { label: 'Ask anything', desc: 'Chat about drills, tactics, or a bad loss.' },
  ];
  const stats = [{ num: '10s', label: 'to log' }, { num: '2', label: 'coaches' }, { num: '6', label: 'skills' }, { num: '$0', label: 'cost' }];
  const foot = `${USE_SUPABASE ? 'Your data syncs to your account' : 'Data stays on this device'} · Free to use`;

  // Desktop: full-width hero, buttons side by side, features in one row
  if (desk) {
    return (
      <View style={s.fill}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ backgroundColor: C.accent, borderBottomLeftRadius: 48, borderBottomRightRadius: 48, paddingHorizontal: 24, paddingTop: compact ? 36 : 64, paddingBottom: compact ? 40 : 64, alignItems: 'center', overflow: 'hidden' }}>
            <CourtLines inset={16} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <BallMark size={48} />
              <Text style={[s.brandText, { fontSize: 48, color: '#FFFFFF' }]}>AceME</Text>
            </View>
            <View style={[s.betaBadge, { marginBottom: compact ? 16 : 28 }]}>
              <Text style={{ fontSize: 10, color: C.ink, fontWeight: '800', letterSpacing: 1 }}>BETA</Text>
            </View>
            <Text style={{ fontSize: compact ? 40 : 56, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', lineHeight: compact ? 46 : 62, fontFamily: HEAD, letterSpacing: -1.5 }}>
              Figure out why{'\n'}
              <Text style={{ color: C.ball }}>you keep losing.</Text>
            </Text>
            <Text style={{ fontSize: 18, color: '#DCE8FA', textAlign: 'center', lineHeight: 27, maxWidth: 520, marginTop: 14 }}>
              Log your matches, see your patterns, and get coaching based on your actual numbers.
            </Text>
            <View style={{ flexDirection: 'row', gap: 14, marginTop: compact ? 22 : 34 }}>
              <Btn label="Get started free" onPress={onGetStarted} style={{ minWidth: 220 }} />
              <Btn label="Try the demo" onPress={onDemo} variant="secondary" style={{ minWidth: 180 }} />
            </View>
          </View>

          <View style={[WRAP, { paddingHorizontal: 24, paddingTop: compact ? 28 : 44, paddingBottom: 32, gap: compact ? 20 : 28 }]}>
            <Card style={{ flexDirection: 'row', padding: 0, overflow: 'hidden', maxWidth: 720, width: '100%', alignSelf: 'center' }}>
              {stats.map((stat, i) => (
                <View key={stat.label} style={{ flex: 1, alignItems: 'center', padding: 16, borderRightWidth: i < 3 ? 1 : 0, borderRightColor: C.border }}>
                  <Text style={{ fontWeight: '700', fontSize: 26, color: C.accent, fontVariant: ['tabular-nums'], fontFamily: HEAD }}>{stat.num}</Text>
                  <Text style={{ fontSize: 11, color: C.muted, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '700' }}>{stat.label}</Text>
                </View>
              ))}
            </Card>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              {features.map(f => (
                <Card key={f.label} style={{ flex: 1, padding: 20, borderRadius: 20 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: C.ink }}>{f.label}</Text>
                  <Text style={{ fontSize: 13, color: C.muted, lineHeight: 19, marginTop: 6 }}>{f.desc}</Text>
                </Card>
              ))}
            </View>
            <Text style={{ fontSize: 12, color: C.muted, textAlign: 'center', fontWeight: '600' }}>{foot}</Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={s.fill}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        {/* Blue court hero */}
        <View style={{ backgroundColor: C.accent, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 24, paddingTop: compact ? 22 : 40, paddingBottom: compact ? 24 : 36, alignItems: 'center', overflow: 'hidden' }}>
          <CourtLines inset={10} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <BallMark size={compact ? 36 : 44} />
            <Text style={[s.brandText, { fontSize: compact ? 36 : 44, color: '#FFFFFF' }]}>AceME</Text>
          </View>
          <View style={[s.betaBadge, { marginBottom: compact ? 12 : 18 }]}>
            <Text style={{ fontSize: 10, color: C.ink, fontWeight: '800', letterSpacing: 1 }}>BETA</Text>
          </View>
          <Text style={{ fontSize: compact ? 22 : 26, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', lineHeight: compact ? 28 : 32, fontFamily: HEAD, letterSpacing: -0.5 }}>
            Figure out why{'\n'}
            <Text style={{ color: C.ball }}>you keep losing.</Text>
          </Text>
          <Text style={{ fontSize: 14, color: '#DCE8FA', textAlign: 'center', lineHeight: 21, maxWidth: 300, marginTop: 8 }}>
            Log your matches, see your patterns, and get coaching based on your actual numbers.
          </Text>
        </View>

        <View style={{ flex: 1, justifyContent: 'space-evenly', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 14, gap: compact ? 12 : 18 }}>
          {/* CTAs */}
          <View>
            <Btn label="Get started free" onPress={onGetStarted} style={{ width: '100%', marginBottom: 10 }} />
            <Btn label="Try the demo" onPress={onDemo} variant="secondary" style={{ width: '100%' }} />
          </View>

          {/* Stats strip */}
          <Card style={{ flexDirection: 'row', padding: 0, overflow: 'hidden' }}>
            {[{ num: '10s', label: 'to log' }, { num: '2', label: 'coaches' }, { num: '6', label: 'skills' }, { num: '$0', label: 'cost' }].map((stat, i) => (
              <View key={stat.label} style={{ flex: 1, alignItems: 'center', padding: compact ? 8 : 12, borderRightWidth: i < 3 ? 1 : 0, borderRightColor: C.border }}>
                <Text style={{ fontWeight: '700', fontSize: 20, color: C.accent, fontVariant: ['tabular-nums'], fontFamily: HEAD }}>{stat.num}</Text>
                <Text style={{ fontSize: 10, color: C.muted, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '700' }}>{stat.label}</Text>
              </View>
            ))}
          </Card>

          {/* Feature grid */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {features.map(f => (
              <Card key={f.label} style={{ flexBasis: '47%', flexGrow: 1, padding: compact ? 10 : 14, borderRadius: 18 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: C.ink }}>{f.label}</Text>
                {!compact && <Text style={{ fontSize: 11, color: C.muted, lineHeight: 16, marginTop: 4 }}>{f.desc}</Text>}
              </Card>
            ))}
          </View>

          <Text style={{ fontSize: 11, color: C.muted, textAlign: 'center', fontWeight: '600' }}>
            {USE_SUPABASE ? 'Your data syncs to your account' : 'Data stays on this device'} · Free to use
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** Desktop: blue brand panel on the left, the form on the right. Phones: just the form. */
function AuthShell({ children }) {
  const desk = useDesk();
  if (!desk) return children;
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ flex: 1, backgroundColor: C.accent, borderTopRightRadius: 48, borderBottomRightRadius: 48, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 48 }}>
        <CourtLines inset={16} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <BallMark size={48} />
          <Text style={[s.brandText, { fontSize: 44, color: '#FFFFFF' }]}>AceME</Text>
        </View>
        <Text style={{ fontSize: 44, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', lineHeight: 50, fontFamily: HEAD, letterSpacing: -1 }}>
          Figure out why{'\n'}
          <Text style={{ color: C.ball }}>you keep losing.</Text>
        </Text>
        <Text style={{ fontSize: 16, color: '#DCE8FA', textAlign: 'center', lineHeight: 24, maxWidth: 380, marginTop: 14 }}>
          Log your matches, see your patterns, and get coaching based on your actual numbers.
        </Text>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

// ─── Screen: Auth (Login / Signup / Forgot password) ──────────────────────────
function AuthScreen({ onAuth, onBack, initialMode, initialErr }) {
  const { height } = useWindowDimensions();
  const desk = useDesk();
  const compact = height < 760;
  const [mode, setMode]     = useState(initialMode || 'login');   // login | signup | forgot
  const [name, setName]     = useState('');
  const [email, setEmail]   = useState('');
  const [pw, setPw]         = useState('');
  const [showPw, setShowPw] = useState(false);
  const [err, setErr]       = useState(initialErr || '');
  const [info, setInfo]     = useState('');
  const [loading, setLoad]  = useState(false);

  function switchMode(m) { setMode(m); setErr(''); setInfo(''); }

  async function submit() {
    setErr(''); setInfo(''); setLoad(true);
    const em = email.trim().toLowerCase();
    try {
      if (mode === 'forgot') {
        if (!em.includes('@')) return setErr('Enter the email you signed up with.');
        await db.sendReset(em);
        setInfo('If that email has an account, a reset link is on its way. Check your inbox and spam folder.');
        return;
      }
      if (mode === 'signup') {
        if (!name.trim())      return setErr('Enter your name.');
        if (!em.includes('@')) return setErr('Enter a valid email.');
        if (pw.length < 6)     return setErr('Password must be 6+ characters.');
        const result = await db.signUp(em, name.trim(), pw);
        onAuth({ ...result, isNew: true });
      } else {
        if (!em || !pw)        return setErr('Please fill in all fields.');
        const result = await db.signIn(em, pw);
        onAuth({ ...result, isNew: false });
      }
    } catch (e) {
      const msg = e.message || '';
      if (msg.includes('already registered')) setErr('Account already exists. Log in instead.');
      else if (msg.includes('Invalid login'))  setErr('Wrong email or password.');
      else if (msg.includes('not confirmed'))  setErr('Check your email to confirm your account.');
      else if (/rate limit/i.test(msg))        setErr('Too many emails sent right now. Wait a few minutes and try again.');
      else setErr(msg || 'Something went wrong. Try again.');
    } finally { setLoad(false); }
  }

  return (
    <AuthShell>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.fill}>
      <ScrollView contentContainerStyle={[{ flexGrow: 1, justifyContent: 'center', padding: compact ? 20 : 28 }, desk && { width: '100%', maxWidth: 460, alignSelf: 'center' }]}>
        <TouchableOpacity onPress={onBack} style={{ marginBottom: compact ? 8 : 20 }}>
          <Text style={{ color: C.muted, fontSize: 13 }}>Back</Text>
        </TouchableOpacity>

        {/* Brand */}
        {!desk && <View style={{ alignItems: 'center', marginBottom: compact ? 14 : 28 }}>
          <BallMark size={compact ? 40 : 52} />
          <Text style={[s.brandText, { fontSize: compact ? 30 : 34, marginTop: 6 }]}>AceME</Text>
          <Text style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Track your tennis</Text>
        </View>}

        {mode === 'forgot' ? (
          <View style={{ marginBottom: 16 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: C.text, marginBottom: 4 }}>Reset your password</Text>
            <Text style={{ fontSize: 13, color: C.muted, lineHeight: 19 }}>Enter your email and we'll send you a link to set a new password.</Text>
          </View>
        ) : (
          <View style={s.modeToggle}>
            {['login', 'signup'].map(m => (
              <TouchableOpacity key={m} style={[s.modeBtn, mode === m && s.modeBtnActive]} onPress={() => switchMode(m)}>
                <Text style={[s.modeBtnText, mode === m && { color: C.ink }]}>{m === 'login' ? 'Log in' : 'Sign up'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <Card style={{ padding: compact ? 18 : 22 }}>
          {mode === 'signup' && (
            <Field label="Your Name" placeholder="First name" value={name} onChangeText={setName} autoCapitalize="words" returnKeyType="next" />
          )}
          <Field label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" returnKeyType="next" />
          {mode !== 'forgot' && (
            <View style={{ position: 'relative', marginBottom: 14 }}>
              <Text style={s.label}>Password</Text>
              <TextInput
                style={s.input}
                placeholder={mode === 'signup' ? 'Min 6 characters' : 'Your password'}
                placeholderTextColor={C.muted}
                secureTextEntry={!showPw}
                value={pw}
                onChangeText={setPw}
                returnKeyType="done"
                onSubmitEditing={submit}
              />
              <TouchableOpacity style={{ position: 'absolute', right: 12, bottom: 12 }} onPress={() => setShowPw(x => !x)}>
                <Text style={{ color: C.accent, fontWeight: '800', fontSize: 12 }}>{showPw ? 'Hide' : 'Show'}</Text>
              </TouchableOpacity>
            </View>
          )}

          {mode === 'login' && USE_SUPABASE && (
            <TouchableOpacity onPress={() => switchMode('forgot')} style={{ alignSelf: 'flex-end', marginBottom: 10, marginTop: -4 }}>
              <Text style={{ fontSize: 12, color: C.accent, fontWeight: '600' }}>Forgot password?</Text>
            </TouchableOpacity>
          )}

          {err  ? <Text style={{ color: C.danger, fontSize: 12, marginBottom: 10 }}>{err}</Text> : null}
          {info ? <Text style={{ color: C.accent, fontSize: 12, marginBottom: 10, lineHeight: 18 }}>{info}</Text> : null}

          <Btn
            label={loading ? '...' : mode === 'login' ? 'Log in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
            onPress={submit} disabled={loading} style={{ marginTop: 4 }}
          />
        </Card>

        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 16, gap: 4 }}>
          {mode === 'forgot' ? (
            <TouchableOpacity onPress={() => switchMode('login')}>
              <Text style={{ fontSize: 13, color: C.accent, fontWeight: '700' }}>Back to log in</Text>
            </TouchableOpacity>
          ) : (
            <>
              <Text style={{ fontSize: 13, color: C.muted }}>{mode === 'login' ? 'No account? ' : 'Have an account? '}</Text>
              <TouchableOpacity onPress={() => switchMode(mode === 'login' ? 'signup' : 'login')}>
                <Text style={{ fontSize: 13, color: C.accent, fontWeight: '700' }}>{mode === 'login' ? 'Sign up free' : 'Log in'}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    </AuthShell>
  );
}

// ─── Screen: Set a new password (opened from the reset email) ─────────────────
function ResetPasswordScreen({ onDone, onBack }) {
  const desk = useDesk();
  const [pw, setPw]        = useState('');
  const [pw2, setPw2]      = useState('');
  const [err, setErr]      = useState('');
  const [loading, setLoad] = useState(false);

  async function submit() {
    setErr('');
    if (pw.length < 6) return setErr('Password must be 6+ characters.');
    if (pw !== pw2)    return setErr('Passwords do not match.');
    setLoad(true);
    try { await db.updatePassword(pw); await onDone(); }
    catch (e) { setErr(e.message || 'Could not update your password.'); }
    finally { setLoad(false); }
  }

  return (
    <AuthShell>
    <ScrollView contentContainerStyle={[{ flexGrow: 1, justifyContent: 'center', padding: 24 }, desk && { width: '100%', maxWidth: 460, alignSelf: 'center' }]}>
      <View style={{ alignItems: 'center', marginBottom: 20 }}>
        <View style={{ marginBottom: 8 }}><BallMark size={40} /></View>
        <Text style={[s.brandText, { fontSize: 26 }]}>New password</Text>
        <Text style={{ fontSize: 12, color: C.muted, marginTop: 4, textAlign: 'center' }}>Choose a new password for your AceME account.</Text>
      </View>
      <Card style={{ padding: 22 }}>
        <Field label="New password" placeholder="Min 6 characters" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" />
        <Field label="Confirm password" placeholder="Type it again" value={pw2} onChangeText={setPw2} secureTextEntry autoCapitalize="none" onSubmitEditing={submit} />
        {err ? <Text style={{ color: C.danger, fontSize: 12, marginBottom: 10 }}>{err}</Text> : null}
        <Btn label={loading ? '...' : 'Save New Password'} onPress={submit} disabled={loading} />
      </Card>
      <TouchableOpacity onPress={onBack} style={{ marginTop: 16, alignItems: 'center' }}>
        <Text style={{ fontSize: 13, color: C.muted }}>Back to log in</Text>
      </TouchableOpacity>
    </ScrollView>
    </AuthShell>
  );
}

// ─── Screen: Onboarding ───────────────────────────────────────────────────────
const DURATIONS = [
  { value: '<1',  label: 'Less than 1 year' },
  { value: '1-3', label: '1–3 years' },
  { value: '3-5', label: '3–5 years' },
  { value: '5+',  label: '5+ years' },
];

function OnboardingScreen({ name, onComplete }) {
  const [step, setStep]   = useState(0);
  const [dur, setDur]     = useState('');
  const [utr, setUtr]     = useState('');
  const [skill, setSkill] = useState(5);
  const canNext = step === 0 ? dur !== '' : true;

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }}>
      <Text style={{ fontSize: 10, color: C.accent, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 }}>SETUP · Step {step + 1} of 3</Text>
      <Text style={[s.brandText, { fontSize: 28, marginBottom: 4 }]}>Welcome, {name}!</Text>
      <Text style={{ color: C.muted, fontSize: 13, marginBottom: 24 }}>3 quick questions to tailor your coaching</Text>

      <Card style={{ padding: 22, marginBottom: 16 }}>
        {step === 0 && (
          <View>
            <Text style={[s.sectionTitle, { marginBottom: 16 }]}>How long have you been playing?</Text>
            {DURATIONS.map(d => (
              <TouchableOpacity key={d.value} onPress={() => setDur(d.value)} style={[s.radioRow, dur === d.value && s.radioRowActive]}>
                <Text style={[{ fontSize: 14, fontWeight: '600', color: C.text }, dur === d.value && { color: C.accent }]}>{d.label}</Text>
                {dur === d.value && <View style={{ marginLeft: 'auto' }}><Icon name="check" size={18} color={C.accent} stroke={2.5} /></View>}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {step === 1 && (
          <View>
            <Text style={[s.sectionTitle, { marginBottom: 6 }]}>What's your singles UTR?</Text>
            <Text style={{ color: C.muted, fontSize: 13, marginBottom: 16, lineHeight: 20 }}>Universal Tennis Rating (1–16 scale). Skip if you don't know yours.</Text>
            <Field label="UTR Rating" placeholder="e.g. 7.5" value={utr} onChangeText={setUtr} keyboardType="decimal-pad" />
            <TouchableOpacity onPress={() => { setUtr(''); setStep(2); }}>
              <Text style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>Skip, I don't know my UTR</Text>
            </TouchableOpacity>
          </View>
        )}

        {step === 2 && (
          <View>
            <Text style={[s.sectionTitle, { marginBottom: 6 }]}>Rate yourself as a player</Text>
            <Text style={{ color: C.muted, fontSize: 13, marginBottom: 16 }}>1 = beginner · 5 = recreational · 10 = professional</Text>
            <Text style={{ fontWeight: '800', fontSize: 56, color: C.accent, textAlign: 'center', marginBottom: 4 }}>{skill}</Text>
            <Text style={{ color: C.textSoft, fontSize: 14, textAlign: 'center', marginBottom: 20, fontWeight: '600' }}>{SKILL_LABELS[skill]}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
              {[1,2,3,4,5,6,7,8,9,10].map(n => (
                <TouchableOpacity key={n} onPress={() => setSkill(n)}>
                  <View style={{ width: (SW - 96) / 10, height: 28, borderRadius: 6, justifyContent: 'center', alignItems: 'center', backgroundColor: n <= skill ? C.accentGlow : C.surface, borderWidth: 1, borderColor: n === skill ? C.accent : C.border }}>
                    <Text style={{ fontSize: 11, fontWeight: n === skill ? '800' : '500', color: n <= skill ? C.accent : C.muted }}>{n}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {step > 0 && <Btn label="Back" onPress={() => setStep(p => p - 1)} variant="secondary" style={{ flex: 1 }} />}
        {step < 2
          ? <Btn label="Continue" onPress={() => setStep(p => p + 1)} disabled={!canNext} style={{ flex: 2 }} />
          : <Btn label="Finish" onPress={() => onComplete({ duration: dur, utr: utr.trim() || null, skill })} style={{ flex: 2 }} />
        }
      </View>
    </ScrollView>
  );
}

// ─── Screen: Log Session (multi-step) ─────────────────────────────────────────
const BLANK = {
  sessionType:'match', date: localISO(new Date()),
  opponent:'', court:'', surface:'Outdoor Hard', result:'W', score:'', format:'standard',
  gamesWon:0, gamesLost:0, breakPointsWon:0, netPointsWon:0,
  winners:0, errors:0, aces:0, dfs:0, firstServe:60,
  mood:'Good', utr:'',
  practiceDuration:60, practiceIntensity:'Medium', practiceFocus:[],
  practiceNotes:'', practiceDrillsCompleted:0, practiceRalliesHit:0,
  practiceFirstServesMade:0, practiceFirstServesAttempted:0,
};

// Turn a saved score string like '6-4, 7-6(5)' back into set boxes
function parseSets(score) {
  const out = [];
  String(score || '').split(/[,;]|\s{2,}/).forEach(part => {
    const m = part.trim().match(/^(\d{1,2})\s*[-–:]\s*(\d{1,2})/);
    if (m) out.push({ a: m[1], b: m[2] });
  });
  return out.slice(0, 5);
}

// ─── Court finder: one GPS read, then a lookup of tennis courts on OpenStreetMap ──
async function findNearbyCourt() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) throw new Error('nogeo');
  const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }));
  const { latitude: la, longitude: lo } = pos.coords;
  const q = `[out:json][timeout:12];(` +
    `nwr(around:120,${la},${lo})[leisure=pitch][sport=tennis];` +
    `nwr(around:250,${la},${lo})[leisure=sports_centre][name];` +
    `nwr(around:150,${la},${lo})[leisure=park][name];` +
    `);out tags center 30;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q),
  });
  if (!r.ok) throw new Error('lookup');
  const els = (await r.json()).elements || [];
  const dist = e => { const c = e.center || e; if (c.lat == null) return 1e9; const dx = (c.lon - lo) * Math.cos(la * Math.PI / 180), dy = c.lat - la; return Math.sqrt(dx * dx + dy * dy) * 111320; };
  const byDist = (a, b) => dist(a) - dist(b);
  const pitches = els.filter(e => e.tags && e.tags.leisure === 'pitch').sort(byDist);
  const named = els.filter(e => e.tags && e.tags.name);
  const centres = named.filter(e => e.tags.leisure === 'sports_centre').sort((a, b) => ((b.tags.sport || '').includes('tennis') ? 1 : 0) - ((a.tags.sport || '').includes('tennis') ? 1 : 0) || byDist(a, b));
  const parks = named.filter(e => e.tags.leisure === 'park').sort(byDist);
  if (!pitches.length && !centres.some(e => (e.tags.sport || '').includes('tennis'))) return { found: false };
  const pit = pitches[0];
  const name = (pit && pit.tags.name) || (centres[0] && centres[0].tags.name) || (parks[0] && parks[0].tags.name) || '';
  const t = (pit && pit.tags) || {};
  let surface = null;
  if (t.indoor === 'yes' || t.covered === 'yes') surface = 'Indoor Hard';
  else if (/hard|acrylic|concrete|asphalt|tartan/.test(t.surface || '')) surface = 'Outdoor Hard';
  return { found: true, name, surface };
}

function CourtField({ value, onChange, onSurface }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg]   = useState('');
  async function find() {
    fx.tap(); setBusy(true); setMsg('');
    try {
      const r = await findNearbyCourt();
      if (!r.found) setMsg('No tennis court on the map near you. Type the name instead.');
      else {
        if (r.name) onChange(r.name);
        if (r.surface) onSurface(r.surface);
        setMsg(r.name ? `Found ${r.name}.` : 'Found a court, but it has no name on the map.');
        fx.success();
      }
    } catch (e) {
      if (e && e.code === 1) setMsg('Location is blocked for this site. Allow it in your browser settings, or type the name.');
      else if (e && e.message === 'nogeo') setMsg('This browser cannot share your location. Type the name instead.');
      else setMsg("Couldn't look that up. Type the court name instead.");
    }
    setBusy(false);
  }
  return (
    <View>
      <Field label="Court (optional)" placeholder="e.g. Lewisville Tennis Center" value={value} onChangeText={onChange} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -6, flexWrap: 'wrap' }}>
        <TouchableOpacity onPress={find} disabled={busy} accessibilityLabel="Find my court" style={[s.btnGhost, { flexDirection: 'row', alignItems: 'center', gap: 6, opacity: busy ? 0.5 : 1 }]}>
          <Icon name="pin" size={15} color={C.accent} />
          <Text style={[s.btnGhostText, { color: C.accent, fontSize: 12 }]}>{busy ? 'Finding...' : "I'm at the court"}</Text>
        </TouchableOpacity>
        {msg ? <Text style={{ fontSize: 12, color: C.muted, flex: 1, minWidth: 160, lineHeight: 17 }}>{msg}</Text> : null}
      </View>
      {!msg && <Text style={{ fontSize: 11, color: C.muted, marginTop: 6 }}>Uses your location once, only to look up the court name.</Text>}
    </View>
  );
}

function LogScreen({ matches = [], initial = null, onSave, onDelete, onCancel }) {
  const editing = !!initial;
  const lastMatch = matches.find(m => m.sessionType !== 'practice');
  const lastPrac  = matches.find(m => m.sessionType === 'practice');
  const recentOpps = [...new Set(matches.filter(m => m.sessionType !== 'practice' && m.opponent).map(m => m.opponent))].slice(0, 4);

  const [form, setForm] = useState(() => initial ? {
    ...BLANK, ...initial,
    practiceFocus: initial.practiceFocus ? [...initial.practiceFocus] : [],
  } : ({
    ...BLANK,
    result: '',
    court:    matches.find(m => m.court)?.court || '',
    surface:  lastMatch?.surface || BLANK.surface,
    format:   lastMatch?.format  || BLANK.format,
    practiceDuration:  lastPrac?.practiceDuration  || BLANK.practiceDuration,
    practiceIntensity: lastPrac?.practiceIntensity || BLANK.practiceIntensity,
    practiceFocus:     lastPrac?.practiceFocus ? [...lastPrac.practiceFocus] : [],
  }));
  const [sets, setSets]           = useState(() => {
    if (!initial) return [{ a: '', b: '' }, { a: '', b: '' }];
    const ps = parseSets(initial.score);
    while (ps.length < 2) ps.push({ a: '', b: '' });
    return ps;
  });
  const [setsTouched, setSetsTouched] = useState(false);
  const [confirmDel, setConfirmDel]   = useState(false);
  const [resultManual, setManual] = useState(editing);
  const [showStats, setShowStats] = useState(editing && initial.perfScore != null);
  const [showMore, setShowMore]   = useState(false);
  const [editDate, setEditDate]   = useState(false);
  const [statsTouched, setTouched] = useState(editing && initial.perfScore != null);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setStat = (k, v) => { set(k, v); setTouched(true); };
  const isPrac = form.sessionType === 'practice';

  // Score from the set boxes
  const validSets = sets.filter(x => x.a !== '' && x.b !== '');
  const score     = validSets.map(x => `${x.a}-${x.b}`).join(', ');
  const gamesWon  = validSets.reduce((t, x) => t + (+x.a), 0);
  const gamesLost = validSets.reduce((t, x) => t + (+x.b), 0);
  const setsWon   = validSets.filter(x => +x.a > +x.b).length;
  const setsLost  = validSets.filter(x => +x.b > +x.a).length;
  useEffect(() => {
    if (resultManual || !validSets.length) return;
    if (setsWon > setsLost) set('result', 'W');
    else if (setsLost > setsWon) set('result', 'L');
  }, [score]);

  const updateSet = (i, key, text) => { setSetsTouched(true); setSets(prev => prev.map((x, j) => (j === i ? { ...x, [key]: text.replace(/\D/g, '').slice(0, 2) } : x))); };
  const toggleFocus = v => set('practiceFocus',
    form.practiceFocus.includes(v) ? form.practiceFocus.filter(x => x !== v) : [...form.practiceFocus, v],
  );

  const canSave = isPrac || !!form.result;

  function save() {
    if (!canSave) return;
    const data = { ...form, opponent: form.opponent.trim(), court: (form.court || '').trim() };
    if (isPrac) {
      data.result = ''; data.perfScore = null;
    } else {
      if (!editing || setsTouched) { data.score = score; data.gamesWon = gamesWon; data.gamesLost = gamesLost; }
      if (!statsTouched) { data.firstServe = 0; data.winners = 0; data.errors = 0; data.aces = 0; data.dfs = 0; }
      data.perfScore = statsTouched ? calcScore(data) : null;
    }
    fx.success();
    onSave(data);
  }

  const chipBox = (on, color = C.accent) => ({ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, borderWidth: 2, borderColor: on ? color : C.border, backgroundColor: on ? color + '1A' : '#FFFFFF' });
  const setBox = { width: 64, height: 52, textAlign: 'center', fontSize: 24, fontWeight: '700', padding: 0, fontFamily: HEAD, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null) };
  const niceDate = (() => { const d = parseISO(form.date); return d ? (form.date === localISO(new Date()) ? 'Today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) : 'Pick a date'; })();

  return (
    <View style={[s.fill, { backgroundColor: C.bg }]}>
      {/* Header */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }}>
        <View>
          <Text style={[s.brandText, { fontSize: 26 }]}>{editing ? 'Edit session' : 'Log session'}</Text>
          <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600' }}>{editing ? 'Change anything, then save' : 'About 10 seconds'}</Text>
        </View>
        <TouchableOpacity onPress={onCancel} style={s.btnGhost}>
          <Text style={s.btnGhostText}>Cancel</Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: editing ? 190 : 120, gap: 14 }} keyboardShouldPersistTaps="handled">

          {/* Match / Practice */}
          {!editing && <View style={s.modeToggle}>
            {[['match', 'Match'], ['practice', 'Practice']].map(([v, label]) => (
              <TouchableOpacity key={v} style={[s.modeBtn, form.sessionType === v && s.modeBtnActive]} onPress={() => set('sessionType', v)}>
                <Text style={[s.modeBtnText, form.sessionType === v && { color: C.ink }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>}

          <CourtField value={form.court} onChange={v => set('court', v)} onSurface={v => set('surface', v)} />

          {!isPrac ? (
            <>
              {/* Result */}
              <View>
                <SectionLabel>How did it go?</SectionLabel>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {[{ label: 'Win', v: 'W', col: C.accent }, { label: 'Loss', v: 'L', col: C.danger }].map(o => {
                    const on = form.result === o.v;
                    return (
                      <TouchableOpacity key={o.v} onPress={() => { fx.tap(); set('result', o.v); setManual(true); }} style={{ flex: 1, paddingVertical: 20, borderRadius: 22, alignItems: 'center', borderWidth: 2, borderColor: on ? C.ink : C.border, backgroundColor: on ? (o.v === 'W' ? C.accent : C.danger) : '#FFFFFF' }}>
                        <Text style={{ fontSize: 22, fontWeight: '700', fontFamily: HEAD, color: on ? '#FFFFFF' : C.muted }}>{o.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Score */}
              <Card style={{ padding: 16 }}>
                <SectionLabel>Score (optional)</SectionLabel>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <Text style={{ width: 46 }} />
                  <Text style={{ width: 64, textAlign: 'center', fontSize: 11, fontWeight: '700', color: C.muted }}>YOU</Text>
                  <Text style={{ width: 14 }} />
                  <Text style={{ width: 64, textAlign: 'center', fontSize: 11, fontWeight: '700', color: C.muted }}>OPP</Text>
                </View>
                {sets.map((x, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <Text style={{ width: 46, fontSize: 12, fontWeight: '700', color: C.muted }}>Set {i + 1}</Text>
                    <TextInput style={[s.input, setBox]} keyboardType="number-pad" maxLength={2} value={x.a} onChangeText={t => updateSet(i, 'a', t)} placeholder="0" placeholderTextColor={C.border} selectTextOnFocus />
                    <Text style={{ width: 14, textAlign: 'center', fontSize: 20, color: C.muted, fontWeight: '700' }}>-</Text>
                    <TextInput style={[s.input, setBox]} keyboardType="number-pad" maxLength={2} value={x.b} onChangeText={t => updateSet(i, 'b', t)} placeholder="0" placeholderTextColor={C.border} selectTextOnFocus />
                  </View>
                ))}
                <View style={{ flexDirection: 'row', gap: 16, marginTop: 2 }}>
                  {sets.length < 5 && <TouchableOpacity onPress={() => { fx.tap(); setSetsTouched(true); setSets(p => [...p, { a: '', b: '' }]); }}><Text style={{ color: C.accent, fontWeight: '800', fontSize: 13 }}>+ Add set</Text></TouchableOpacity>}
                  {sets.length > 1 && <TouchableOpacity onPress={() => { fx.tap(); setSetsTouched(true); setSets(p => p.slice(0, -1)); }}><Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Remove set</Text></TouchableOpacity>}
                </View>
              </Card>

              {/* Opponent */}
              <View>
                <Field label="Opponent (optional)" placeholder="e.g. J. Smith" value={form.opponent} onChangeText={v => set('opponent', v)} />
                {recentOpps.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6 }}>
                    {recentOpps.map(o => (
                      <TouchableOpacity key={o} onPress={() => { fx.tap(); set('opponent', o); }} style={chipBox(form.opponent === o)}>
                        <Text style={{ fontSize: 12, fontWeight: '700', textTransform: 'capitalize', color: form.opponent === o ? C.accent : C.muted }}>{o}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* Setup (prefilled from your last match) */}
              <View>
                <SectionLabel>Surface{lastMatch && !editing ? ' (from your last match)' : ''}</SectionLabel>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                  {SURFACES.map(o => <TouchableOpacity key={o.value} onPress={() => { fx.tap(); set('surface', o.value); }} style={[chipBox(form.surface === o.value), { flex: 1, alignItems: 'center' }]}><Text style={{ fontSize: 13, fontWeight: '700', color: form.surface === o.value ? C.accent : C.muted }}>{o.value}</Text></TouchableOpacity>)}
                </View>
                <SectionLabel>Format</SectionLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {MATCH_FORMATS.map(f => (
                    <TouchableOpacity key={f.value} onPress={() => { fx.tap(); set('format', f.value); }} style={chipBox(form.format === f.value)}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: form.format === f.value ? C.accent : C.muted }}>{f.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Date */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 13, color: C.textSoft, fontWeight: '700' }}>Date: {niceDate}</Text>
                <TouchableOpacity onPress={() => setEditDate(x => !x)}><Text style={{ color: C.accent, fontWeight: '800', fontSize: 13 }}>{editDate ? 'Done' : 'Change'}</Text></TouchableOpacity>
              </View>
              {editDate && <Field label="Date (YYYY-MM-DD)" placeholder="2026-12-28" value={form.date} onChangeText={v => set('date', v)} />}

              {/* Optional stats */}
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <TouchableOpacity onPress={() => setShowStats(x => !x)} style={{ padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink }}>Add stats for a performance score</Text>
                    <Text style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Optional. Winners, errors, 1st serve %</Text>
                  </View>
                  <Icon name={showStats ? 'chevronUp' : 'chevronDown'} size={20} />
                </TouchableOpacity>
                {showStats && (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                      {[['winners', 'Winners'], ['errors', 'Errors'], ['aces', 'Aces'], ['dfs', 'Double faults']].map(([k, label]) => (
                        <View key={k} style={{ width: (Math.min(SW, MAX_W) - 32 - 32 - 12) / 2 }}>
                          <Stepper label={label} value={form[k]} onChange={v => setStat(k, v)} />
                        </View>
                      ))}
                    </View>
                    <View style={{ marginTop: 12 }}>
                      <Stepper label="1st serve %" value={form.firstServe} onChange={v => setStat('firstServe', v)} max={100} unit="%" />
                    </View>
                    <TouchableOpacity onPress={() => setShowMore(x => !x)} style={{ marginTop: 14 }}>
                      <Text style={{ color: C.accent, fontWeight: '800', fontSize: 13 }}>{showMore ? 'Hide extra stats' : 'More stats (break points, net points, UTR)'}</Text>
                    </TouchableOpacity>
                    {showMore && (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
                        {[['breakPointsWon', 'Break pts won'], ['netPointsWon', 'Net pts won']].map(([k, label]) => (
                          <View key={k} style={{ width: (Math.min(SW, MAX_W) - 32 - 32 - 12) / 2 }}>
                            <Stepper label={label} value={form[k]} onChange={v => set(k, v)} />
                          </View>
                        ))}
                        <View style={{ width: '100%' }}><Field label="Opp. UTR (optional)" placeholder="e.g. 8.5" value={form.utr} onChangeText={v => set('utr', v)} keyboardType="decimal-pad" /></View>
                      </View>
                    )}
                  </View>
                )}
              </Card>
            </>
          ) : (
            <>
              <View>
                <SectionLabel>How long?{lastPrac && !editing ? ' (from your last practice)' : ''}</SectionLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {[30, 45, 60, 90, 120].map(v => (
                    <TouchableOpacity key={v} onPress={() => { fx.tap(); set('practiceDuration', v); }} style={chipBox(form.practiceDuration === v)}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: form.practiceDuration === v ? C.accent : C.muted }}>{v} min</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Stepper label="Or type it" value={form.practiceDuration} onChange={v => set('practiceDuration', v)} min={1} max={300} unit=" min" />
              </View>

              <View>
                <SectionLabel>Intensity</SectionLabel>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {['Low', 'Medium', 'High'].map(v => (
                    <TouchableOpacity key={v} onPress={() => { fx.tap(); set('practiceIntensity', v); }} style={[chipBox(form.practiceIntensity === v), { flex: 1, alignItems: 'center' }]}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: form.practiceIntensity === v ? C.accent : C.muted }}>{v}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View>
                <SectionLabel>Focus areas</SectionLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {PRACTICE_FOCUSES.map(f => {
                    const sel = form.practiceFocus.includes(f.value);
                    return (
                      <TouchableOpacity key={f.value} onPress={() => { fx.tap(); toggleFocus(f.value); }} style={chipBox(sel)}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: sel ? C.accent : C.muted }}>{f.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <TouchableOpacity onPress={() => setShowMore(x => !x)} style={{ padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink }}>Add details</Text>
                    <Text style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Optional. Drills, rallies, serves, notes</Text>
                  </View>
                  <Icon name={showMore ? 'chevronUp' : 'chevronDown'} size={20} />
                </TouchableOpacity>
                {showMore && (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                      {[['practiceDrillsCompleted', 'Drills', 99], ['practiceRalliesHit', 'Rallies', 999], ['practiceFirstServesMade', '1st serves made', 500], ['practiceFirstServesAttempted', '1st serves tried', 500]].map(([k, label, max]) => (
                        <View key={k} style={{ width: (Math.min(SW, MAX_W) - 32 - 32 - 12) / 2 }}>
                          <Stepper label={label} value={form[k]} onChange={v => set(k, v)} max={max} />
                        </View>
                      ))}
                    </View>
                    <View style={{ marginTop: 12 }}>
                      <Field label="Notes" placeholder="What did you work on?" value={form.practiceNotes} onChangeText={v => set('practiceNotes', v)} multiline numberOfLines={3} style={{ height: 72, textAlignVertical: 'top' }} />
                    </View>
                  </View>
                )}
              </Card>
            </>
          )}

          {/* Mood */}
          <View>
            <SectionLabel>How did you feel?</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[['Great', 'Great'], ['Good', 'Good'], ['Okay', 'Okay'], ['Tired', 'Tired'], ['Poor', 'Poor']].map(([label, v]) => (
                <TouchableOpacity key={v} onPress={() => { fx.tap(); set('mood', v); }} style={chipBox(form.mood === v)}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: form.mood === v ? C.accent : C.muted }}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Save */}
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: 20, backgroundColor: C.bg }}>
        {!canSave && <Text style={{ textAlign: 'center', fontSize: 12, color: C.muted, fontWeight: '700', marginBottom: 8 }}>Pick Win or Loss to save</Text>}
        <Btn label={editing ? 'Save changes' : isPrac ? 'Save practice' : 'Save match'} onPress={save} disabled={!canSave} />
        {editing && onDelete && (confirmDel ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <View style={{ flex: 1 }}><Btn label="Keep it" onPress={() => setConfirmDel(false)} variant="secondary" /></View>
            <TouchableOpacity onPress={onDelete} style={{ flex: 1, backgroundColor: C.danger, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 15 }}>Yes, delete</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity onPress={() => setConfirmDel(true)} style={{ alignItems: 'center', paddingTop: 12 }}>
            <Text style={{ color: C.danger, fontWeight: '800', fontSize: 14 }}>Delete this session</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/** Shown right after saving: what changed because of this session */
function SavedScreen({ entry, before, goal, onDone, onCoach }) {
  const isPrac = entry.sessionType === 'practice';
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start(); }, [pop]);

  const sumUp = list => {
    const ms = list.filter(m => m.sessionType !== 'practice');
    const st = ms.filter(m => m.perfScore != null);
    const w  = ms.filter(m => m.result === 'W').length;
    return {
      n: ms.length, rate: ms.length ? Math.round((w / ms.length) * 100) : null,
      fs: st.length ? statAvg(st, 'firstServe') : null,
      best: st.length ? Math.max(...st.map(m => m.perfScore)) : null,
    };
  };
  const b = sumUp(before), a = sumUp([entry, ...before]);
  const gB = goalStats(before, goal), gA = goalStats([entry, ...before], goal);
  const sl = entry.perfScore != null ? scoreLabel(entry.perfScore) : null;

  const items = [];
  if (!isPrac) {
    if (b.n > 0 && a.rate !== b.rate) items.push({ up: a.rate > b.rate, title: 'Win rate', text: `${b.rate}% to ${a.rate}%` });
    if (b.fs != null && entry.perfScore != null) {
      const d = Math.round(a.fs - b.fs);
      if (d !== 0) items.push({ up: d > 0, title: '1st serve average', text: `${Math.round(b.fs)}% to ${Math.round(a.fs)}%` });
    }
    if (entry.perfScore != null && b.best != null && entry.perfScore > b.best) items.push({ up: true, title: 'New personal best', text: `Score ${entry.perfScore}, up from ${b.best}` });
  }
  const goalHitNow = gA.thisWeek >= goal && gB.thisWeek < goal;
  items.push({ up: goalHitNow || undefined, title: goalHitNow ? 'Weekly goal hit' : 'This week', text: goalHitNow ? `${gA.thisWeek} of ${goal} sessions done` : `${gA.thisWeek} of ${goal} sessions` });
  if (gA.streak > 0) items.push({ up: gA.streak > gB.streak || undefined, title: 'Goal streak', text: `${gA.streak} week${gA.streak === 1 ? '' : 's'} in a row` });

  const first = before.length === 0;
  const headline = first ? 'First one logged!' : isPrac ? 'Practice logged' : entry.result === 'W' ? 'Win logged' : 'Loss logged';
  const sub = isPrac ? `${entry.practiceDuration} min · ${entry.practiceIntensity}` : [entry.opponent ? `vs ${entry.opponent}` : null, entry.score || null].filter(Boolean).join(' · ');

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 28 }}>
      <Animated.View style={{ transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }], opacity: pop }}>
        <View style={{ backgroundColor: C.accent, borderRadius: 28, paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center', overflow: 'hidden', marginTop: 10 }}>
          <CourtLines />
          <BallMark size={44} />
          <Text style={{ fontSize: 32, fontWeight: '700', color: '#FFFFFF', fontFamily: HEAD, letterSpacing: -1, marginTop: 8 }}>{headline}</Text>
          {sub ? <Text style={{ fontSize: 14, color: '#DCE8FA', marginTop: 4, fontWeight: '600' }}>{sub}</Text> : null}
          {sl && (
            <View style={{ marginTop: 14, backgroundColor: C.ink, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 18, alignItems: 'center' }}>
              <Text style={{ fontSize: 30, fontWeight: '700', color: C.ball, fontFamily: HEAD }}>{entry.perfScore}<Text style={{ fontSize: 14, color: '#DCE8FA' }}>/100</Text></Text>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF', letterSpacing: 1, textTransform: 'uppercase' }}>{sl.label}</Text>
            </View>
          )}
        </View>
      </Animated.View>

      <View style={{ gap: 10, marginTop: 16 }}>
        {items.map((it, i) => (
          <Card key={i} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20 }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: it.up === true ? C.ball : it.up === false ? 'rgba(198,40,40,0.10)' : '#E6EDF6' }}>
              {it.up === true ? <Icon name="arrowUp" size={18} /> : it.up === false ? <Icon name="arrowDown" size={18} color={C.danger} /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.ink }} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, color: C.muted, fontWeight: '700' }}>{it.title}</Text>
              <Text style={{ fontSize: 16, color: C.ink, fontWeight: '800', fontFamily: HEAD }}>{it.text}</Text>
            </View>
          </Card>
        ))}
        {!isPrac && entry.perfScore == null && (
          <Text style={{ fontSize: 12, color: C.muted, lineHeight: 18, textAlign: 'center', paddingHorizontal: 12 }}>
            Add winners, errors and 1st serve % next time to get a performance score.
          </Text>
        )}
        {first && <Text style={{ fontSize: 12, color: C.muted, lineHeight: 18, textAlign: 'center', paddingHorizontal: 12 }}>Log two more matches to see your trend and skill chart.</Text>}
      </View>

      <View style={{ gap: 10, marginTop: 20 }}>
        <Btn label="Done" onPress={onDone} />
        {!isPrac && <Btn label="Get coach feedback" onPress={onCoach} variant="secondary" />}
      </View>
    </ScrollView>
  );
}

// ─── Screen: Dashboard ────────────────────────────────────────────────────────

/** Weekly goal + streak */
// ── Phone reminders (web push) ──
const VAPID_PUBLIC = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY || '';
const isIOSWeb = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
const isInstalled = () => {
  try { return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e) { return false; }
};
const b64ToBytes = b64 => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};
const push = {
  canPush: () => Platform.OS === 'web' && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  async current() {
    if (!this.canPush()) return null;
    const reg = await navigator.serviceWorker.getRegistration('/');
    return reg ? reg.pushManager.getSubscription() : null;
  },
  async enable() {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('denied');
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) });
    let tz = 'America/Chicago';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) {}
    await db.savePushSub(sub.toJSON(), tz);
    try { window.dispatchEvent(new Event('aceme-push')); } catch (e) {}
  },
  async disable() {
    const sub = await this.current();
    if (sub) { const ep = sub.endpoint; await sub.unsubscribe(); await db.removePushSub(ep); }
    try { window.dispatchEvent(new Event('aceme-push')); } catch (e) {}
  },
  async forgetThisDevice() {
    const sub = await this.current();
    if (sub) { const ep = sub.endpoint; await sub.unsubscribe(); await db.removePushSub(ep); }
  },
  async test() {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('AceME reminders are on', { body: "We'll notify you when your weekly goal or streak is at risk.", icon: '/icon-192.png', tag: 'aceme-test' });
  },
};

// Own-time reminder times run from 7:00 AM to 9:45 PM in quarter hours. The school-day reminder is fixed at 4:15 PM, when team practice lets out.
const DEFAULT_TIME = { hour: 18, min: 0 };
const timeOk = h => h >= 7 && h <= 21;
const fmtTime = (h, m) => `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;

function ClockPicker({ hour, min, onChange }) {
  const [mode, setMode] = useState('hour');
  const pm = hour >= 12;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const SIZE = 216, C0 = 108, R = 78;
  const at = (i, r) => ({ x: C0 + r * Math.sin(i * Math.PI / 6), y: C0 - r * Math.cos(i * Math.PI / 6) });
  const selIdx = mode === 'hour' ? h12 % 12 : Math.round(min / 5) % 12;
  const hand = at(selIdx, R);
  const flip = toPm => {
    let h = toPm ? (hour % 12) + 12 : hour % 12;
    if (!timeOk(h)) h = toPm ? 12 : 7;
    fx.tap(); onChange(h, min);
  };
  const seg = on => ({ fontSize: 38, fontWeight: '700', fontFamily: HEAD, color: on ? C.accent : C.ink, fontVariant: ['tabular-nums'] });
  const dial = [];
  for (let i = 0; i < 12; i++) {
    const p = at(i, R);
    let label, on, off, press, lab;
    if (mode === 'hour') {
      const n = i === 0 ? 12 : i; const h24 = (n % 12) + (pm ? 12 : 0);
      label = String(n); on = n === h12; off = !timeOk(h24); lab = `Hour ${n}`;
      press = () => { fx.tap(); onChange(h24, min); setMode('min'); };
    } else {
      const m = i * 5; const quarter = m % 15 === 0;
      label = quarter ? String(m).padStart(2, '0') : ''; on = m === min; off = !quarter; lab = quarter ? `Minute ${m}` : '';
      press = () => { fx.tap(); onChange(hour, m); };
    }
    dial.push(
      <TouchableOpacity key={i} disabled={off || (mode === 'min' && !label)} accessibilityLabel={lab || undefined} onPress={press}
        style={{ position: 'absolute', left: p.x - 19, top: p.y - 19, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.accent : 'transparent' }}>
        {label ? <Text style={{ fontSize: 15, fontWeight: '700', color: on ? '#FFFFFF' : off ? C.border : C.ink }}>{label}</Text>
               : <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: C.border }} />}
      </TouchableOpacity>
    );
  }
  return (
    <View style={{ alignItems: 'center', marginTop: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity accessibilityLabel="Set hour" onPress={() => setMode('hour')}><Text style={seg(mode === 'hour')}>{h12}</Text></TouchableOpacity>
          <Text style={[seg(false), { marginHorizontal: 2 }]}>:</Text>
          <TouchableOpacity accessibilityLabel="Set minutes" onPress={() => setMode('min')}><Text style={seg(mode === 'min')}>{String(min).padStart(2, '0')}</Text></TouchableOpacity>
        </View>
        <View style={{ gap: 4 }}>
          {[['AM', false], ['PM', true]].map(([l, isPm]) => (
            <TouchableOpacity key={l} accessibilityLabel={l} onPress={() => pm !== isPm && flip(isPm)}
              style={{ paddingHorizontal: 12, height: 30, borderRadius: 10, borderWidth: 1, borderColor: pm === isPm ? C.accent : C.border, backgroundColor: pm === isPm ? C.accentGlow : '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: pm === isPm ? C.accent : C.muted }}>{l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <View style={{ width: SIZE, height: SIZE, marginTop: 8, borderRadius: SIZE / 2, backgroundColor: '#F4F6F9', borderWidth: 1, borderColor: C.border }}>
        <Svg width={SIZE} height={SIZE} style={{ position: 'absolute', left: -1, top: -1 }} pointerEvents="none">
          <Line x1={C0} y1={C0} x2={hand.x} y2={hand.y} stroke={C.accent} strokeWidth={2} />
          <Circle cx={C0} cy={C0} r={4} fill={C.accent} />
        </Svg>
        {dial}
      </View>
      <Text style={{ fontSize: 11, color: C.muted, marginTop: 6 }}>{mode === 'hour' ? 'Tap the hour, then the minutes.' : 'Tap the minutes, or tap the hour to change it.'}</Text>
    </View>
  );
}
/** Pick the days you usually play and what time to be asked "Did you play today?" */
function PlaySchedule({ remind, onRemind }) {
  const days = (remind && remind.days) || [];
  const hasHour = remind && Number.isInteger(remind.hour);
  const hour = hasHour ? remind.hour : DEFAULT_TIME.hour;
  const min = hasHour ? (Number.isInteger(remind.min) ? remind.min : 0) : DEFAULT_TIME.min;
  const save = (d, h, m) => { fx.tap(); onRemind && onRemind({ days: d, hour: h, min: m }); };
  const toggle = i => save(days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort(), hour, min);
  const chip = on => ({ borderRadius: 12, borderWidth: 1, borderColor: on ? C.accent : C.border, backgroundColor: on ? C.accentGlow : '#FFFFFF', alignItems: 'center', justifyContent: 'center' });
  return (
    <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.border }}>
      <Text style={{ fontSize: 13, fontWeight: '800', color: C.ink }}>School days</Text>
      <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 2, lineHeight: 17 }}>You get a nudge at 4:15 PM, right after practice, unless you already logged that day. This one is automatic and pauses on school breaks.</Text>

      <Text style={{ fontSize: 13, fontWeight: '800', color: C.ink, marginTop: 16 }}>Your own time</Text>
      <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 2, lineHeight: 17 }}>Play on your own, like weekends or over break? Pick the days and a time and we'll ask you after.</Text>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <TouchableOpacity key={i} accessibilityLabel={`Play day ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}`} onPress={() => toggle(i)} style={[chip(days.includes(i)), { flex: 1, height: 38 }]}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: days.includes(i) ? C.accent : C.muted }}>{d}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {days.length > 0 ? (
        <>
          <Text style={{ fontSize: 13, fontWeight: '800', color: C.ink, marginTop: 14 }}>Remind me at {fmtTime(hour, min)}</Text>
          <ClockPicker hour={hour} min={min} onChange={(h, m) => save(days, h, m)} />
        </>
      ) : <Text style={{ fontSize: 11, color: C.muted, marginTop: 8 }}>No days picked, so no extra reminders.</Text>}
    </View>
  );
}

/** Setup steps for an iPhone location trigger that opens the log screen */
function CourtShortcutCard() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = (typeof window !== 'undefined' && window.location ? window.location.origin : 'https://your-aceme-address') + '/?log=1';
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch (e) { setCopied(false); }
  };
  return (
    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 14, marginTop: 14, ...SHADOW }}>
      <TouchableOpacity onPress={() => setOpen(o => !o)} accessibilityLabel="Court shortcut" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="pin" size={20} color={C.accent} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink, fontFamily: HEAD }}>Open AceME when you reach the court</Text>
          {!open && <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 2 }}>An iPhone shortcut that jumps straight to logging.</Text>}
        </View>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} />
      </TouchableOpacity>
      {open && (
        <View style={{ marginTop: 10, gap: 6 }}>
          {['Open the Shortcuts app, tap Automation, then New Automation.', 'Choose Arrive and pick your court. Set it to Run Immediately.', 'Add the Open URLs action and paste the link below.'].map((t, i) => (
            <Text key={i} style={{ fontSize: 12, color: C.textSoft, lineHeight: 18 }}>{i + 1}. {t}</Text>
          ))}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <View style={{ flex: 1, backgroundColor: C.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 }}>
              <Text numberOfLines={1} style={{ fontSize: 12, color: C.text }}>{link}</Text>
            </View>
            <TouchableOpacity onPress={copy} style={[s.btnGhost, { paddingVertical: 8 }]}><Text style={[s.btnGhostText, { color: C.accent }]}>{copied ? 'Copied' : 'Copy link'}</Text></TouchableOpacity>
          </View>
          <Text style={{ fontSize: 11, color: C.muted, lineHeight: 16, marginTop: 4 }}>The link opens in Safari, so log in there once. A website can't watch your location in the background, which is why this uses the iPhone's own arrival trigger. Want a heads up first? Add a Show Notification action before Open URLs.</Text>
        </View>
      )}
    </View>
  );
}

// Can this browser be asked for reminders at all? (web, signed-in accounts, and either a push-capable browser or an iPhone that still needs installing)
const canOfferReminders = () => Platform.OS === 'web' && USE_SUPABASE && !!VAPID_PUBLIC && typeof window !== 'undefined' && (push.canPush() || (isIOSWeb() && !isInstalled()));

// Shown once, right after a new account is set up.
function RemindersStep({ onDone }) {
  const ios = isIOSWeb() && !isInstalled();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const turnOn = async () => {
    setBusy(true); setMsg('');
    try { await push.enable(); try { await push.test(); } catch (e) {} fx.success(); onDone(); return; }
    catch (e) { setMsg(e.message === 'denied' ? 'Notifications are blocked right now. You can allow them later in your browser or phone settings.' : (e.message || 'Could not turn on reminders.')); }
    setBusy(false);
  };
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: C.ball, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
        <Icon name="bell" size={28} />
      </View>
      <Text style={[s.brandText, { fontSize: 28, marginBottom: 6 }]}>Don't forget to log practice</Text>
      <Text style={{ color: C.textSoft, fontSize: 14, lineHeight: 21, marginBottom: 20 }}>
        We send one nudge at 4:15 PM on school days, right after practice, so your sessions actually get logged. You can also set your own times for playing on your own.
      </Text>
      {ios ? (
        <Card style={{ padding: 18, marginBottom: 16 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink, marginBottom: 6 }}>On iPhone, one quick step first</Text>
          <Text style={{ fontSize: 13, color: C.textSoft, lineHeight: 20 }}>Tap the Share button in Safari, choose Add to Home Screen, then open AceME from your Home Screen. You'll see a card on the Home tab to turn reminders on.</Text>
        </Card>
      ) : null}
      {msg ? <Text style={{ fontSize: 12, color: C.danger, marginBottom: 10, lineHeight: 18 }}>{msg}</Text> : null}
      {ios
        ? <Btn label="Got it" onPress={onDone} />
        : <Btn label={busy ? 'Turning on...' : 'Turn on reminders'} onPress={turnOn} disabled={busy} />}
      {!ios && <TouchableOpacity onPress={onDone} style={{ alignSelf: 'center', marginTop: 16, padding: 6 }}><Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Not now</Text></TouchableOpacity>}
    </ScrollView>
  );
}

// Top-of-Home prompt for anyone who has not turned reminders on. "Later" hides it for 3 days.
function ReminderPrompt() {
  const KEY = 'aceme_remind_prompt_v1';
  const [state, setState] = useState('checking');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [hidden, setHidden] = useState(() => { try { const t = Number(localStorage.getItem(KEY)); return !!t && Date.now() - t < 3 * 86400000; } catch (e) { return false; } });
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (!canOfferReminders()) { live && setState('hidden'); return; }
      if (isIOSWeb() && !isInstalled()) { live && setState('ios'); return; }
      if (Notification.permission === 'denied') { live && setState('hidden'); return; }
      let sub = null; try { sub = await push.current(); } catch (e) {}
      live && setState(sub && Notification.permission === 'granted' ? 'hidden' : 'off');
    };
    check();
    window.addEventListener('aceme-push', check);
    return () => { live = false; window.removeEventListener('aceme-push', check); };
  }, []);
  if (hidden || state === 'checking' || state === 'hidden') return null;
  const later = () => { setHidden(true); try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} };
  const turnOn = async () => {
    setBusy(true); setMsg('');
    try { await push.enable(); try { await push.test(); } catch (e) {} fx.success(); }
    catch (e) { setMsg(e.message === 'denied' ? 'Notifications are blocked. Allow them in your browser or phone settings.' : (e.message || 'Could not turn on reminders.')); }
    setBusy(false);
  };
  return (
    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOW }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.ball, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="bell" size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink, fontFamily: HEAD }}>Get a nudge after practice</Text>
        <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 2, lineHeight: 17 }}>{state === 'ios' ? 'On iPhone, tap Share, then Add to Home Screen, and open AceME from there to turn reminders on.' : 'One reminder at 4:15 PM on school days so you never forget to log.'}</Text>
        {msg ? <Text style={{ fontSize: 12, color: C.danger, marginTop: 4 }}>{msg}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
          {state === 'off' && <TouchableOpacity onPress={turnOn} disabled={busy}><Text style={{ color: C.accent, fontWeight: '800', fontSize: 13 }}>{busy ? 'Turning on...' : 'Turn on'}</Text></TouchableOpacity>}
          <TouchableOpacity onPress={later}><Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Later</Text></TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function ReminderCard({ remind, onRemind }) {
  const [state, setState] = useState('checking'); // checking | off | on | denied | ios-install | hidden
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (Platform.OS !== 'web' || !USE_SUPABASE || !VAPID_PUBLIC) { live && setState('hidden'); return; }
      if (isIOSWeb() && !isInstalled()) { live && setState('ios-install'); return; }
      if (!push.canPush()) { live && setState('hidden'); return; }
      if (Notification.permission === 'denied') { live && setState('denied'); return; }
      let sub = null; try { sub = await push.current(); } catch (e) {}
      live && setState(sub && Notification.permission === 'granted' ? 'on' : 'off');
    };
    check();
    window.addEventListener('aceme-push', check);
    return () => { live = false; window.removeEventListener('aceme-push', check); };
  }, []);
  if (state === 'checking' || state === 'hidden') return null;

  const turnOn = async () => {
    setBusy(true); setMsg('');
    try { await push.enable(); setState('on'); try { await push.test(); } catch (e) {} }
    catch (e) { if (e.message === 'denied') { setState('denied'); } else setMsg(e.message || 'Could not turn on reminders.'); }
    setBusy(false);
  };
  const turnOff = async () => { setBusy(true); try { await push.disable(); setState('off'); } catch (e) { setMsg('Could not turn off reminders.'); } setBusy(false); };

  return (
    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 14, marginTop: 14, ...SHADOW }}>
      <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink, fontFamily: HEAD }}>Phone reminders</Text>
      {state === 'ios-install' && <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 4, lineHeight: 18 }}>On iPhone, tap the Share button in Safari, choose Add to Home Screen, then open AceME from your Home Screen and turn reminders on here.</Text>}
      {state === 'denied' && <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 4, lineHeight: 18 }}>Notifications are blocked for AceME. Allow them in your browser or phone settings, then come back.</Text>}
      {state === 'off' && (
        <>
          <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 4, lineHeight: 18 }}>Get a notification when you're about to miss your weekly goal or lose a streak. One a day at most.</Text>
          <View style={{ marginTop: 10 }}><Btn label={busy ? 'Turning on...' : 'Turn on reminders'} onPress={turnOn} disabled={busy} /></View>
        </>
      )}
      {state === 'on' && (
        <>
          <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 4, lineHeight: 18 }}>Reminders are on for this device.</Text>
          <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 2, lineHeight: 18 }}>{(() => { const br = breakOn(localISO(new Date())); if (!br) return 'The school-day reminder pauses by itself on school breaks.'; const back = resumeLabel(br); return `${br.label} right now, so the school reminder is paused${back ? ` until ${back}` : ' until school starts'}. Your own-time reminders still go out.`; })()}</Text>
          <PlaySchedule remind={remind} onRemind={onRemind} />
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
            <TouchableOpacity onPress={() => push.test().catch(() => setMsg('Could not show a test.'))}><Text style={{ color: C.accent, fontWeight: '800', fontSize: 13 }}>Send a test</Text></TouchableOpacity>
            <TouchableOpacity onPress={turnOff} disabled={busy}><Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Turn off</Text></TouchableOpacity>
          </View>
        </>
      )}
      {msg ? <Text style={{ fontSize: 12, color: C.danger, marginTop: 6 }}>{msg}</Text> : null}
    </View>
  );
}

function NudgeCard({ nudge, onLog }) {
  const key = 'aceme_nudge_dismissed_v1';
  const today = localISO(new Date());
  const [hidden, setHidden] = useState(() => { try { return typeof localStorage !== 'undefined' && localStorage.getItem(key) === today; } catch (e) { return false; } });
  if (!nudge || hidden) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(key, today); } catch (e) {} };
  return (
    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOW }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.ball, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="bolt" size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink, fontFamily: HEAD }}>{nudge.title}</Text>
        <Text style={{ fontSize: 12, color: C.textSoft, marginTop: 2, lineHeight: 17 }}>{nudge.text}</Text>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
          <TouchableOpacity onPress={onLog}><Text style={{ color: C.accent, fontWeight: '800', fontSize: 13 }}>Log now</Text></TouchableOpacity>
          <TouchableOpacity onPress={dismiss}><Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Not today</Text></TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function GoalCard({ stats, goal, onGoal, locked, style }) {
  const hit = stats.thisWeek >= goal;
  const left = Math.max(0, goal - stats.thisWeek);
  const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <View style={[{ backgroundColor: C.ball, borderRadius: 28, padding: 16, marginBottom: 14 }, style]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#2B3300' }}>This week</Text>
          <Text style={{ fontSize: 38, fontWeight: '700', color: C.ink, fontVariant: ['tabular-nums'], fontFamily: HEAD, letterSpacing: -1 }}>{stats.thisWeek}<Text style={{ fontSize: 20, color: '#4A5600' }}>/{goal}</Text></Text>
        </View>
        <View style={{ alignItems: 'center', backgroundColor: C.ink, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16 }}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.5 1 2 2 2 0-3-1-5 1-8z" fill="#FF7A1A" stroke="#FF7A1A" strokeWidth="1.5" strokeLinejoin="round" /></Svg>
          <Text style={{ fontSize: 24, fontWeight: '700', color: C.ball, fontFamily: HEAD, lineHeight: 28 }}>{stats.streak}</Text>
          <Text style={{ fontSize: 10, fontWeight: '700', color: '#F4F7FB' }}>week streak</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 5, marginTop: 12 }}>
        {DAYS.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 10, backgroundColor: stats.days[i] ? C.ink : 'rgba(15,27,45,0.10)' }}>
            {stats.days[i] ? <Icon name="check" size={14} color={C.ball} stroke={3} /> : <Text style={{ fontSize: 11, fontWeight: '800', color: '#2B3300' }}>{d}</Text>}
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
        <Text style={{ fontSize: 12, color: C.ink, fontWeight: '700', flex: 1 }}>
          {hit ? 'Weekly goal hit.' : stats.breakWeek ? `${stats.breakWeek.label}. Your streak is safe.` : stats.thisWeek === 0 ? 'Nothing logged yet this week.' : `${left} more to hit your goal.`}
        </Text>
        {!locked && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 10, fontWeight: '700', color: '#2B3300' }}>GOAL</Text>
            <TouchableOpacity onPress={() => onGoal(Math.max(1, goal - 1))} style={s.goalBtn}><Text style={s.goalBtnText}>−</Text></TouchableOpacity>
            <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink, minWidth: 14, textAlign: 'center' }}>{goal}</Text>
            <TouchableOpacity onPress={() => onGoal(Math.min(14, goal + 1))} style={s.goalBtn}><Text style={s.goalBtnText}>+</Text></TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

/** Blue win-rate hero with court lines */
function HeroCard({ rate, wins, losses, style }) {
  return (
    <View style={[{ backgroundColor: C.accent, borderRadius: 28, paddingVertical: 22, paddingHorizontal: 20, marginBottom: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      <CourtLines />
      <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 2, color: '#DCE8FA', textTransform: 'uppercase' }}>Win rate</Text>
      <Text style={{ fontSize: 88, fontWeight: '700', color: '#FFFFFF', fontFamily: HEAD, letterSpacing: -4, lineHeight: 96 }}>{rate}%</Text>
      <View style={{ backgroundColor: C.ink, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 16, marginTop: 2 }}>
        <Text style={{ fontSize: 13, fontWeight: '800', letterSpacing: 1, color: C.ball, textTransform: 'uppercase' }}>{wins} {wins === 1 ? 'win' : 'wins'} · {losses} {losses === 1 ? 'loss' : 'losses'}</Text>
      </View>
    </View>
  );
}

/** Performance score over time (line chart) */
function TrendChart({ points, width }) {
  const H = 130, padL = 26, padR = 8, padT = 10, padB = 22;
  const w = width, iw = w - padL - padR, ih = H - padT - padB;
  const n = points.length;
  const x = i => padL + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = v => padT + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;
  const line = points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
  const fmt = d => { const m = String(d).match(/^\d{4}-(\d{2})-(\d{2})/); return m ? `${+m[1]}/${+m[2]}` : ''; };
  return (
    <Svg width={w} height={H}>
      {[0, 50, 100].map(g => (
        <React.Fragment key={g}>
          <Line x1={padL} y1={y(g)} x2={w - padR} y2={y(g)} stroke={C.border} strokeWidth="1" />
          <SvgText x={padL - 6} y={y(g) + 3} textAnchor="end" fill={C.muted} fontSize="9">{g}</SvgText>
        </React.Fragment>
      ))}
      <Polyline points={line} fill="none" stroke={C.accent} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <Circle key={i} cx={x(i)} cy={y(p.v)} r="6" fill={p.win ? C.ball : C.ink} stroke={C.ink} strokeWidth="2.5" />
      ))}
      {points.map((p, i) => (i === 0 || i === n - 1 || (n > 4 && i === Math.floor((n - 1) / 2))) ? (
        <SvgText key={'l' + i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fill={C.muted} fontSize="9">{fmt(p.date)}</SvgText>
      ) : null)}
    </Svg>
  );
}

/** Build the data used by trend chart + share image */
function trendPoints(matches) {
  return matches
    .filter(m => m.sessionType !== 'practice' && m.perfScore != null)
    .map((m, idx) => ({ v: m.perfScore, date: m.date || '', win: m.result === 'W', idx }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.idx - a.idx));
}

/** Web only: draw a 1080x1920 stats card and share / download it */
async function shareStatsImage(name, stat) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const W = 1080, H = 1920;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const F = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1D56B0'); grad.addColorStop(1, '#0F2F66');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // court lines
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 6;
  g.strokeRect(50, 50, W - 100, H - 100);
  g.textAlign = 'center';

  g.fillStyle = '#E4F84A'; g.font = `800 104px ${F}`; g.fillText('AceME', W / 2, 200);
  g.fillStyle = '#DCE8FA'; g.font = `600 36px ${F}`; g.fillText('TENNIS PERFORMANCE TRACKER', W / 2, 262);

  g.fillStyle = '#FFFFFF'; g.font = `700 64px ${F}`; g.fillText(String(name || 'Player').slice(0, 22), W / 2, 430);

  g.fillStyle = '#FFFFFF'; g.font = `800 290px ${F}`; g.fillText(`${stat.winRate}%`, W / 2, 710);
  g.fillStyle = '#E4F84A'; g.font = `700 48px ${F}`; g.fillText(`WIN RATE  ·  ${stat.wins}W - ${stat.losses}L`, W / 2, 790);

  const boxes = [
    { l: '1ST SERVE', v: stat.fs === '-' ? '-' : `${stat.fs}%`, c: '#B45309' },
    { l: 'AVG WINNERS', v: String(stat.w), c: '#1D56B0' },
    { l: 'AVG ERRORS', v: String(stat.e), c: '#C62828' },
    { l: 'AVG SCORE', v: stat.score != null ? String(stat.score) : '-', c: '#0F1B2D' },
  ];
  const bw = 440, bh = 220, gx = 40, x0 = (W - (bw * 2 + gx)) / 2;
  boxes.forEach((b, i) => {
    const bx = x0 + (i % 2) * (bw + gx), by = 880 + Math.floor(i / 2) * (bh + gx);
    g.fillStyle = '#FFFFFF'; g.strokeStyle = '#0F1B2D'; g.lineWidth = 6;
    g.beginPath(); g.roundRect ? g.roundRect(bx, by, bw, bh, 36) : g.rect(bx, by, bw, bh); g.fill(); g.stroke();
    g.fillStyle = '#4A5B73'; g.font = `700 32px ${F}`; g.fillText(b.l, bx + bw / 2, by + 70);
    g.fillStyle = b.c; g.font = `800 100px ${F}`; g.fillText(b.v, bx + bw / 2, by + 170);
  });

  // trend line
  const pts = stat.trend || [];
  const tx = 130, tw = W - 260, ty = 1520, th = 200;
  g.fillStyle = '#DCE8FA'; g.font = `700 32px ${F}`; g.fillText('PERFORMANCE TREND', W / 2, ty - 50);
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2;
  [0, 0.5, 1].forEach(f => { g.beginPath(); g.moveTo(tx, ty + th * f); g.lineTo(tx + tw, ty + th * f); g.stroke(); });
  if (pts.length >= 2) {
    const X = i => tx + (i / (pts.length - 1)) * tw;
    const Y = v => ty + th - (v / 100) * th;
    g.strokeStyle = '#E4F84A'; g.lineWidth = 9; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(i), Y(p.v)) : g.moveTo(X(i), Y(p.v)))); g.stroke();
    pts.forEach((p, i) => {
      g.fillStyle = p.win ? '#E4F84A' : '#0F1B2D'; g.strokeStyle = '#FFFFFF'; g.lineWidth = 5;
      g.beginPath(); g.arc(X(i), Y(p.v), 16, 0, Math.PI * 2); g.fill(); g.stroke();
    });
  } else {
    g.fillStyle = '#DCE8FA'; g.font = `500 36px ${F}`; g.fillText('Log more matches to see your trend', W / 2, ty + th / 2 + 12);
  }

  g.fillStyle = '#FFFFFF'; g.font = `700 44px ${F}`; g.fillText('Track your game free at', W / 2, 1782);
  g.fillStyle = '#E4F84A'; g.font = `800 52px ${F}`; g.fillText('aceme-iw14.vercel.app', W / 2, 1842);

  const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
  if (!blob) throw new Error('Could not create the image.');
  const file = new File([blob], 'aceme-stats.png', { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'My AceME stats', text: 'My tennis stats on AceME' });
      return 'shared';
    }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'aceme-stats.png';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

/** Trend chart sized to whatever room its card gives it */
function TrendBox({ points }) {
  const [w, setW] = useState(0);
  return (
    <View onLayout={e => setW(Math.floor(e.nativeEvent.layout.width))}>
      {w > 0 && <TrendChart points={points} width={w} />}
    </View>
  );
}

function DashboardScreen({ user, matches, isDemo, goal = 3, onGoal, onLog, onLogout, remind, onRemind }) {
  const desk = useDesk();
  const pad = desk ? 24 : 16;
  const GAP = desk ? 20 : 14;
  const matchOnly = matches.filter(m => m.sessionType !== 'practice');
  const wins      = matchOnly.filter(m => m.result === 'W').length;
  const losses    = matchOnly.length - wins;
  const avg = k   => statAvg(matchOnly, k);
  const aFS = avg('firstServe'), aAce = avg('aces'), aW = avg('winners'), aE = avg('errors');
  const statM = matchOnly.filter(m => m.perfScore != null);

  const radar = (matchOnly.length && statM.length) ? {
    Serve:       Math.min(100, aFS + 5),
    Aggression:  Math.min(100, Math.round((aW  / 35) * 100)),
    Consistency: Math.min(100, 100 - Math.round((aE / 35) * 100)),
    Accuracy:    Math.min(100, aFS),
    'Win Rate':  Math.round((wins / matchOnly.length) * 100),
    Aces:        Math.min(100, Math.round((aAce / 15) * 100)),
  } : null;

  const scored = matches.filter(m => m.perfScore != null);
  const avgScore = scored.length ? Math.round(scored.reduce((s, m) => s + m.perfScore, 0) / scored.length) : null;
  const avgSL = avgScore !== null ? scoreLabel(avgScore) : null;

  const trend = trendPoints(matches);
  const bySurface = [...new Set(matchOnly.map(m => m.surface).filter(Boolean))].map(sf => {
    const ms = matchOnly.filter(m => m.surface === sf);
    const w = ms.filter(m => m.result === 'W').length;
    const sc = ms.filter(m => m.perfScore != null);
    return { surface: sf, n: ms.length, w, rate: Math.round((w / ms.length) * 100), score: sc.length ? Math.round(sc.reduce((a, m) => a + m.perfScore, 0) / sc.length) : null };
  }).sort((a, b) => b.n - a.n);

  const gStats = isDemo ? { thisWeek: 2, days: [true, false, true, false, false, false, false], streak: 4 } : goalStats(matches, goal);
  const [shareMsg, setShareMsg] = useState('');
  async function share() {
    setShareMsg('Making your image…');
    try {
      const r = await shareStatsImage(user.name, {
        winRate: Math.round((wins / matchOnly.length) * 100), wins, losses,
        fs: statM.length ? aFS.toFixed(0) : '-', w: statM.length ? aW.toFixed(0) : '-', e: statM.length ? aE.toFixed(0) : '-', score: avgScore, trend,
      });
      setShareMsg(r === 'downloaded' ? 'Saved as aceme-stats.png.' : '');
    } catch (e) { setShareMsg(e.message || 'Could not make the image.'); }
    setTimeout(() => setShareMsg(''), 4000);
  }

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={[WRAP, { padding: pad, paddingBottom: desk ? 48 : 112 }]}>
      {/* Header */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <View>
          <Text style={[s.brandText, { fontSize: 30 }]}>
            {matchOnly.length ? `Hey, ${user.name.split(' ')[0]}` : `Hey, ${user.name.split(' ')[0]}`}
          </Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>
            {matches.length ? `${matches.length} session${matches.length > 1 ? 's' : ''} tracked` : 'Log your first session'}
          </Text>
        </View>
        <View style={{ gap: 6 }}>
          {isDemo && <View style={{ paddingHorizontal: 10, paddingVertical: 3, backgroundColor: 'rgba(180,83,9,0.10)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(180,83,9,0.4)' }}><Text style={{ fontSize: 10, color: C.warn, fontWeight: '700' }}>DEMO</Text></View>}
          <TouchableOpacity onPress={onLogout}><Text style={{ fontSize: 12, color: C.muted }}>Logout</Text></TouchableOpacity>
        </View>
      </View>

      {!isDemo && <NudgeCard nudge={nudgeFor(matches, goal)} onLog={onLog} />}
      {!isDemo && <ReminderPrompt />}
      <Row desk={desk} gap={GAP}>
        {matchOnly.length > 0 && <HeroCard rate={Math.round((wins / matchOnly.length) * 100)} wins={wins} losses={losses} style={{ marginBottom: GAP }} />}
        <GoalCard stats={gStats} goal={isDemo ? 3 : goal} onGoal={onGoal} locked={isDemo} style={{ marginBottom: GAP }} />
      </Row>

      {!matchOnly.length ? (
        <View style={{ alignItems: 'center', paddingVertical: 36, gap: 16 }}>
          <BallMark size={64} />
          <Text style={{ fontSize: 20, fontWeight: '700', color: C.text }}>No matches yet</Text>
          <Text style={{ fontSize: 13, color: C.muted, textAlign: 'center', maxWidth: 280, lineHeight: 20 }}>Log a match and your stats, skill chart, and coaching will show up here.</Text>
          <Btn label="Log my first match" onPress={onLog} style={{ marginTop: 8 }} />
        </View>
      ) : (
        <>
          {/* Stat trio */}
          <View style={{ flexDirection: 'row', gap: desk ? 20 : 10, marginBottom: GAP }}>
            <View style={{ flex: 1 }}><StatCard label="1st serve" value={statM.length ? `${aFS.toFixed(0)}%` : '-'} color={C.ink} /></View>
            <View style={{ flex: 1 }}><StatCard label="Winners" value={statM.length ? aW.toFixed(0) : '-'} sub={statM.length ? `${aE.toFixed(0)} avg errors` : 'Add stats'} color={C.ink} /></View>
            <View style={{ flex: 1 }}><StatCard label="Avg score" value={avgScore !== null ? String(avgScore) : '-'} sub={avgSL ? avgSL.label : 'Add stats'} color={C.ink} /></View>
          </View>

          {/* Radar + trend */}
          <Row desk={desk} gap={GAP}>
            {radar && (
              <Card style={{ padding: 18, marginBottom: GAP, alignItems: desk ? 'stretch' : 'center' }}>
                <SectionLabel>Skill Profile</SectionLabel>
                <View style={{ alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 }}>
                  <RadarChart data={radar} size={desk ? 260 : undefined} />
                </View>
              </Card>
            )}
            <Card style={{ padding: 18, marginBottom: GAP }}>
              <SectionLabel>Performance Trend</SectionLabel>
              {trend.length >= 2 ? (
                <>
                  <TrendBox points={trend} />
                  <Text style={{ fontSize: 11, color: C.muted, marginTop: 6 }}>
                    Match score over time · yellow dot win, dark dot loss
                  </Text>
                </>
              ) : (
                <Text style={{ fontSize: 12, color: C.muted, lineHeight: 18 }}>Log 2 or more matches with stats to see your trend.</Text>
              )}
            </Card>
          </Row>

          {/* Surface breakdown + overview */}
          <Row desk={desk} gap={GAP}>
          {bySurface.length > 0 && (
            <Card style={{ padding: 18, marginBottom: GAP }}>
              <SectionLabel>By Surface</SectionLabel>
              {bySurface.map(r => (
                <View key={r.surface} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                    <Text style={{ fontSize: 12, color: C.text, fontWeight: '600' }}>{r.surface}</Text>
                    <Text style={{ fontSize: 12, color: SC[r.surface] || C.accent, fontWeight: '800' }}>{r.rate}% <Text style={{ color: C.muted, fontWeight: '500' }}>· {r.w}/{r.n} won{r.score != null ? ` · score ${r.score}` : ''}</Text></Text>
                  </View>
                  <Bar value={r.rate} max={100} color={SC[r.surface] || C.accent} />
                </View>
              ))}
            </Card>
          )}

          {/* Performance bars */}
          {statM.length > 0 && <Card style={{ padding: 18, marginBottom: GAP }}>
            <SectionLabel>Performance Overview</SectionLabel>
            {[{ label:'1st Serve %',val:aFS,max:100,color:C.warn },{ label:'Avg Winners',val:aW,max:40,color:C.accent },{ label:'Avg Errors',val:aE,max:40,color:C.danger }].map(bar => (
              <View key={bar.label} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                  <Text style={{ fontSize: 12, color: C.muted }}>{bar.label}</Text>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: bar.color, fontVariant: ['tabular-nums'] }}>{bar.val.toFixed(1)}</Text>
                </View>
                <Bar value={bar.val} max={bar.max} color={bar.color} />
              </View>
            ))}
          </Card>}

          </Row>

          {/* Recent form */}
          <Card style={{ padding: 18, marginBottom: GAP }}>
            <SectionLabel>Recent Form</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {matchOnly.slice(0, 10).map((m, i) => (
                <View key={i} style={{ width: 32, height: 32, borderRadius: 8, justifyContent: 'center', alignItems: 'center', backgroundColor: m.result === 'W' ? C.accentGlow : 'rgba(198,40,40,0.10)', borderWidth: 1.5, borderColor: m.result === 'W' ? C.accent : C.danger }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: m.result === 'W' ? C.accent : C.danger }}>{m.result}</Text>
                </View>
              ))}
            </View>
          </Card>

          {Platform.OS === 'web' && (
            <>
              <Btn label="Share my stats" icon="share" onPress={share} variant="secondary" style={desk ? { alignSelf: 'flex-start', paddingHorizontal: 32 } : undefined} />
              {shareMsg ? <Text style={{ fontSize: 12, color: C.muted, textAlign: 'center', marginTop: 8 }}>{shareMsg}</Text> : null}
            </>
          )}
        </>
      )}
      {!isDemo && <ReminderCard remind={remind} onRemind={onRemind} />}
      {!isDemo && <CourtShortcutCard />}
    </ScrollView>
  );
}

// ─── Screen: History ──────────────────────────────────────────────────────────
function HistoryScreen({ matches, onLog, onEdit }) {
  const desk = useDesk();
  const pad = desk ? 24 : 16;
  const fmtLabel = v => MATCH_FORMATS.find(f => f.value === v)?.label || v;

  return (
    <View style={{ flex: 1 }}>
      <View style={[WRAP, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: pad, paddingBottom: 8 }]}>
        <View>
          <Text style={[s.brandText, { fontSize: 26 }]}>Match History</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>{matches.length} session{matches.length !== 1 ? 's' : ''}</Text>
        </View>
        <Btn label="+ New" onPress={onLog} style={{ paddingHorizontal: 16, paddingVertical: 9 }} textStyle={{ fontSize: 13 }} />
      </View>

      {matches.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <Icon name="list" size={40} color={C.muted} />
          <Text style={{ color: C.muted, fontSize: 14 }}>No sessions logged yet</Text>
          <Btn label="Log a session" onPress={onLog} />
        </View>
      ) : (
        <FlatList
          key={desk ? 'grid' : 'list'}
          numColumns={desk ? 2 : 1}
          columnWrapperStyle={desk ? { gap: 12 } : undefined}
          data={matches}
          keyExtractor={(_, i) => i.toString()}
          contentContainerStyle={[WRAP, { padding: pad, gap: desk ? 12 : 8, paddingBottom: desk ? 48 : 112 }]}
          renderItem={({ item: m, index }) => {
            const isPrac = m.sessionType === 'practice';
            const sl = m.perfScore != null ? scoreLabel(m.perfScore) : null;
            return (
              <TouchableOpacity activeOpacity={onEdit ? 0.7 : 1} onPress={() => onEdit && onEdit(index)} accessibilityLabel={`Edit session ${index + 1}`} style={desk ? { width: 'calc(50% - 6px)' } : undefined}>
              <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {/* Badge */}
                <View style={{ width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: isPrac ? 'rgba(109,40,217,0.10)' : m.result === 'W' ? C.accentGlow : 'rgba(198,40,40,0.10)', borderWidth: 1.5, borderColor: isPrac ? C.purple : m.result === 'W' ? C.accent : C.danger }}>
                  <Text style={{ fontSize: isPrac ? 16 : 12, fontWeight: '800', color: isPrac ? C.purple : m.result === 'W' ? C.accent : C.danger }}>{isPrac ? 'P' : m.result}</Text>
                </View>

                {/* Info */}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 2 }}>
                    {isPrac ? `Practice · ${m.practiceIntensity}` : (m.opponent ? <>vs <Text style={{ textTransform: 'capitalize' }}>{m.opponent}</Text></> : 'Match')}
                  </Text>
                  <Text style={{ fontSize: 11, color: C.muted }}>
                    {m.date}{m.court ? ` · ${m.court}` : ''} · {m.mood}
                    {isPrac ? ` · ${m.practiceDuration}min` : m.score ? ` · ${m.score}` : ''}
                    {!isPrac && m.format !== 'standard' ? ` · ${fmtLabel(m.format)}` : ''}
                  </Text>
                  {sl && <Text style={{ fontSize: 10, fontWeight: '700', color: sl.color, marginTop: 2 }}>{m.perfScore}/100 · {sl.label}</Text>}
                </View>

                {/* Mini stats */}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {isPrac
                    ? [['MIN', m.practiceDuration, C.purple], ['DRL', m.practiceDrillsCompleted, C.info]].map(([l, v, c]) => (
                        <View key={l} style={{ alignItems: 'center' }}>
                          <Text style={{ fontWeight: '800', fontSize: 15, color: c, fontVariant: ['tabular-nums'] }}>{v}</Text>
                          <Text style={{ fontSize: 9, color: C.muted, fontWeight: '600' }}>{l}</Text>
                        </View>
                      ))
                    : (m.perfScore == null ? [] : [['W', m.winners, C.accentSoft], ['E', m.errors, C.danger]]).map(([l, v, c]) => (
                        <View key={l} style={{ alignItems: 'center' }}>
                          <Text style={{ fontWeight: '800', fontSize: 15, color: c, fontVariant: ['tabular-nums'] }}>{v}</Text>
                          <Text style={{ fontSize: 9, color: C.muted, fontWeight: '600' }}>{l}</Text>
                        </View>
                      ))}
                </View>
                {onEdit && <Icon name="chevronRight" size={18} color={C.muted} />}
              </Card>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

// ─── Screen: AI Coach (analysis) ─────────────────────────────────────────────
function CoachScreen({ user, matches, isDemo, reports = [], onSaveReport }) {
  const desk = useDesk();
  const [demoReport, setDemoReport] = useState(null);
  const [errorMsg, setErrorMsg]     = useState('');
  const [loading, setLoading]       = useState(false);
  const [fresh, setFresh]           = useState(null);    // id of the report that was just made (animates once)
  const [open, setOpen]             = useState(null);    // id of the expanded past report
  const matchOnly = matches.filter(m => m.sessionType !== 'practice');
  const wins      = matchOnly.filter(m => m.result === 'W').length;
  const losses    = matchOnly.length - wins;
  const avg = k   => statAvg(matchOnly, k);
  const aFS = avg('firstServe'), aW = avg('winners'), aE = avg('errors');
  const hasStat = matchOnly.some(m => m.perfScore != null);

  const summary = matches.map(m => {
    if (m.sessionType === 'practice') return `${m.date}: PRACTICE ${m.practiceDuration}min ${m.practiceIntensity} Focus:${m.practiceFocus?.join(',')||'general'}`;
    return `${m.date}: vs ${m.opponent || 'opponent'} ${m.result} ${m.score || ''}${m.perfScore != null ? ` W:${m.winners} E:${m.errors} 1st:${m.firstServe}%` : ''}`;
  }).join('\n');

  async function analyze() {
    setLoading(true); setErrorMsg(''); setDemoReport(null);
    if (isDemo) { setTimeout(() => { setDemoReport({ id: 'demo', at: new Date().toISOString(), text: DEMO_ANALYSIS, meta: '4W · 1L' }); setFresh('demo'); setLoading(false); fx.aiReady(); }, 900); return; }
    try {
      const text = await callAI(
        'You are a straight-talking tennis coach. Every bullet under 18 words. Plain text only: no emojis, no symbols.',
        [{ role: 'user', content: `Sessions:\n${summary}\n\nStats: ${wins}W/${losses}L${hasStat ? `, 1st:${aFS.toFixed(0)}%, W:${aW.toFixed(0)}, E:${aE.toFixed(0)}` : ''}\n\n**Insights**\n- **[short lead-in]:** [data-backed insight] (3 bullets)\n\n**Key Weakness**\n- **[short lead-in]:** [biggest problem]\n\n**Training Drills**\n- **[drill name]:** [reps and focus] (3 drills)` }],
      );
      const id = String(Date.now());
      onSaveReport && onSaveReport({ id, at: new Date().toISOString(), text, meta: `${wins}W · ${losses}L` });
      setFresh(id);
      fx.aiReady();
    } catch (e) { setErrorMsg(e.message || 'Connection failed.'); }
    setLoading(false);
  }

  const list    = isDemo ? (demoReport ? [demoReport] : []) : reports;
  const latest  = list[0];
  const past    = list.slice(1);
  const fmt = iso => { try { const d = new Date(iso); return `${d.toLocaleDateString()} · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; } catch { return ''; } };
  const preview = txt => { const l = String(txt).split('\n').map(x => x.trim()).filter(x => x && !/^\*\*/.test(x)); return (l[0] || '').replace(/^[-•]\s*/, '').slice(0, 90); };

  return (
    <ScrollView contentContainerStyle={[WRAP, { padding: desk ? 24 : 16, paddingBottom: desk ? 48 : 112 }]}>
      <Text style={[s.brandText, { fontSize: 28, marginBottom: 4 }]}>AI Coach</Text>
      <Text style={{ color: C.muted, fontSize: 13, marginBottom: 20 }}>Based on the matches you've logged.</Text>

      {!matchOnly.length && !latest ? (
        <Card style={{ padding: 40, alignItems: 'center' }}>
          <View style={{ marginBottom: 12 }}><Icon name="sparkle" size={36} color={C.accent} /></View>
          <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center' }}>Log at least one match to get coached.</Text>
        </Card>
      ) : (
        <>
          {matchOnly.length > 0 && (
            <Btn label={loading ? 'Analyzing…' : latest ? 'Get a new analysis' : 'Get my analysis'} onPress={analyze} disabled={loading} style={[{ marginBottom: 20 }, desk && { alignSelf: 'flex-start', paddingHorizontal: 40 }]} />
          )}

          {errorMsg ? (
            <Card style={{ padding: 18, marginBottom: 14, borderColor: C.danger }}>
              <Text style={{ color: C.danger, fontSize: 13, fontWeight: '700', marginBottom: 4 }}>Coach error</Text>
              <Text style={{ color: C.text, fontSize: 13, lineHeight: 19 }}>{errorMsg}</Text>
            </Card>
          ) : null}

          {loading && (
            <Card style={{ padding: 24, alignItems: 'center', marginBottom: 14 }}>
              <View style={{ marginBottom: 8 }}><BallMark size={34} /></View>
              <Text style={{ color: C.muted, fontSize: 13 }}>Reading your matches…</Text>
            </Card>
          )}

          {latest && !loading && (
            <Card style={{ padding: 22, marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <Text style={{ fontSize: 10, color: C.accent, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' }}>Latest report</Text>
                <Text style={{ fontSize: 11, color: C.muted, fontWeight: '600' }}>{fmt(latest.at)}{latest.meta ? ` · ${latest.meta}` : ''}</Text>
              </View>
              <CoachMsg text={latest.text} animate={fresh === latest.id} report />
            </Card>
          )}

          {past.length > 0 && (
            <>
              <SectionLabel>Past reports</SectionLabel>
              {past.map(r => (
                <TouchableOpacity key={r.id} activeOpacity={0.8} onPress={() => setOpen(open === r.id ? null : r.id)} style={{ marginBottom: 10 }}>
                  <Card style={{ padding: 16 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 12, color: C.accent, fontWeight: '800' }}>{fmt(r.at)}{r.meta ? ` · ${r.meta}` : ''}</Text>
                      <Icon name={open === r.id ? 'chevronUp' : 'chevronDown'} size={18} />
                    </View>
                    {open === r.id
                      ? <View style={{ marginTop: 14 }}><CoachMsg text={r.text} report /></View>
                      : <Text numberOfLines={2} style={{ fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 19 }}>{preview(r.text)}</Text>}
                  </Card>
                </TouchableOpacity>
              ))}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

// ─── Screen: Ask Coach (chat) ─────────────────────────────────────────────────
const COACHES = {
  tech: {
    id:'tech', name:'Technical', emoji:'chart', tagline:'Numbers and drills',
    color: C.info, bgColor: 'rgba(14,116,144,0.10)', borderColor: 'rgba(14,116,144,0.4)',
    prompts: ['Break down my game from the data','What patterns in my losses?','Give me a practice plan','How do I cut errors?'],
    sys: (name, sl, hist) => `You are a technical tennis coach. Player: ${name}. Stats: ${sl}. ${hist}. Be precise, max 4 bullets under 20 words. Plain text only: no emojis, no symbols.`,
  },
  moti: {
    id:'moti', name:'Motivational', emoji:'bolt', tagline:'Straight talk, with support',
    color: '#C2410C', bgColor: 'rgba(194,65,12,0.10)', borderColor: 'rgba(194,65,12,0.4)',
    prompts: ['Am I improving over time?','How to play more consistently?','How to stay focused under pressure?','How to enjoy the game more?'],
    sys: (name, sl, hist) => `You are a motivating tennis coach. Player: ${name}. Stats: ${sl}. ${hist}. Be encouraging, max 4 bullets under 18 words. Plain text only: no emojis, no symbols.`,
  },
};

// Row of suggested questions: swipe on phones, arrows + mouse wheel on desktop
function PromptStrip({ prompts, history, loading, onPick }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ x: 0, w: 0, cw: 0 });
  const asked = new Set(history.filter(m => m.role === 'user').map(m => m.content));
  const left = prompts.filter(q => !asked.has(q));
  const isWeb = Platform.OS === 'web' && !(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: none)').matches); // touch phones just swipe
  const more = pos.cw > pos.w + 2;
  const canL = more && pos.x > 4, canR = more && pos.x < pos.cw - pos.w - 4;
  const go = d => ref.current && ref.current.scrollTo({ x: Math.max(0, pos.x + d), animated: true });

  useEffect(() => {
    if (!isWeb || !ref.current || !ref.current.getScrollableNode) return;
    const node = ref.current.getScrollableNode();
    if (!node) return;
    const onWheel = e => {
      if (node.scrollWidth <= node.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { node.scrollLeft += e.deltaY; e.preventDefault(); }
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [isWeb, left.length]);

  if (!left.length) return null;
  const arrow = (dir, onPress, enabled) => (
    <TouchableOpacity onPress={onPress} disabled={!enabled} accessibilityLabel={dir === 'left' ? 'Scroll suggestions left' : 'Scroll suggestions right'}
      style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: C.border, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.3, ...SHADOW }}>
      <Icon name={dir === 'left' ? 'chevronLeft' : 'chevronRight'} size={18} />
    </TouchableOpacity>
  );
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg, paddingTop: 8, flexDirection: 'row', alignItems: 'center' }}>
      {isWeb && more && <View style={{ paddingLeft: 10 }}>{arrow('left', () => go(-220), canL)}</View>}
      <ScrollView
        ref={ref} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }} contentContainerStyle={{ paddingLeft: 12, paddingRight: 24, gap: 8 }} scrollEventThrottle={16}
        onScroll={e => setPos(p => ({ ...p, x: e.nativeEvent.contentOffset.x }))}
        onLayout={e => setPos(p => ({ ...p, w: e.nativeEvent.layout.width }))}
        onContentSizeChange={w => setPos(p => ({ ...p, cw: w }))}
      >
        {left.map(q => (
          <TouchableOpacity key={q} disabled={loading} onPress={() => onPick(q)} style={[s.btnGhost, { opacity: loading ? 0.4 : 1 }]}>
            <Text style={[s.btnGhostText, { fontSize: 12 }]}>{q}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {isWeb && more && <View style={{ paddingRight: 10 }}>{arrow('right', () => go(220), canR)}</View>}
    </View>
  );
}

function ChatScreen({ user, matches, isDemo, savedChats, onSaveChats }) {
  const desk = useDesk();
  const [active, setActive]         = useState('tech');
  const [histories, setHistories]   = useState(() => (isDemo ? { tech: [], moti: [] } : { tech: savedChats?.tech || [], moti: savedChats?.moti || [] }));
  const histRef = useRef(histories);
  const [freshKey, setFreshKey]      = useState(null);   // 'coach:index' of the message that should type out
  const [input, setInput]           = useState('');
  const [loading, setLoad]          = useState(false);
  const scrollRef = useRef(null);
  const coach = COACHES[active];
  const history = histories[active];
  const setHistoryFor = (key, arr) => {
    const nextAll = { ...histRef.current, [key]: arr };
    histRef.current = nextAll;
    setHistories(nextAll);
  };
  const setHistory = arr => setHistoryFor(active, arr);
  const persist = () => {
    if (isDemo || !onSaveChats) return;
    const clean = k => histRef.current[k].filter(m => !String(m.content).startsWith('**Error**')).slice(-30);
    onSaveChats({ tech: clean('tech'), moti: clean('moti') });
  };
  function clearChat() { setHistory([]); persist(); }

  const matchOnly = matches.filter(m => m.sessionType !== 'practice');
  const wins = matchOnly.filter(m => m.result === 'W').length;
  const avg = k => statAvg(matchOnly, k);
  const hasStat = matchOnly.some(m => m.perfScore != null);
  const sl = matchOnly.length ? `${wins}W/${matchOnly.length - wins}L${hasStat ? `, 1st:${avg('firstServe').toFixed(0)}%, W:${avg('winners').toFixed(0)}, E:${avg('errors').toFixed(0)}` : ''}` : 'No matches yet';
  const hist = matches.length ? `Sessions: ${matches.slice(0,5).map(m=>m.sessionType==='practice'?`Practice ${m.practiceDuration}min`:`vs ${m.opponent} ${m.result}`).join(', ')}` : '';

  async function send(override) {
    const msg = override ?? input;
    if (!msg.trim()) return;
    const key = active;
    const next = [...history, { role: 'user', content: msg }];
    setHistory(next); setInput(''); setLoad(true);
    if (isDemo) {
      setTimeout(() => {
        setHistoryFor(key, [...next, { role: 'assistant', content: DEMO_CHAT[key] }]);
        setFreshKey(`${key}:${next.length}`);
        setLoad(false);
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
      }, 800);
      return;
    }
    try {
      const text = await callAI(coach.sys(user.name, sl, hist), next.filter(m => !String(m.content).startsWith('**Error**')).map(m => ({ role: m.role, content: m.content })));
      setHistoryFor(key, [...next, { role: 'assistant', content: text }]);
      setFreshKey(`${key}:${next.length}`);
      persist();
    } catch (e) {
      setHistoryFor(key, [...next, { role: 'assistant', content: `**Error**\n- ${e.message}` }]);
    }
    setLoad(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }} keyboardVerticalOffset={80}>
      <View style={[{ flex: 1 }, desk && { width: '100%', maxWidth: 820, alignSelf: 'center' }]}>
        {/* Coach picker */}
        <View style={{ flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 8 }}>
          {Object.values(COACHES).map(c => (
            <TouchableOpacity key={c.id} onPress={() => { setActive(c.id); setInput(''); }} style={{ flex:1, flexDirection:'row', alignItems:'center', gap:8, padding:12, borderRadius:12, borderWidth:1.5, borderColor: active===c.id?c.color:C.border, backgroundColor: active===c.id?c.bgColor:C.card }}>
              <Icon name={c.emoji} size={20} color={active === c.id ? c.color : C.muted} />
              <View>
                <Text style={{ fontSize: 12, fontWeight: '700', color: active === c.id ? c.color : C.text }}>{c.name}</Text>
                <Text style={{ fontSize: 9, color: C.muted }}>{c.tagline}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Messages */}
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 20 }}>
          {history.length > 0 && !loading && (
            <TouchableOpacity onPress={clearChat} style={{ alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 12 }}>
              <Text style={{ fontSize: 12, color: C.muted, fontWeight: '700' }}>Clear this conversation</Text>
            </TouchableOpacity>
          )}
          {history.length === 0 && (
            <View style={{ alignItems: 'center', paddingTop: 40, gap: 12 }}>
              <Icon name={coach.emoji} size={40} color={coach.color} />
              <Text style={{ fontSize: 14, fontWeight: '700', color: coach.color }}>{coach.name} Coach</Text>
              <Text style={{ fontSize: 12, color: C.muted, marginBottom: 16 }}>{matchOnly.length ? 'Ask about your matches.' : 'Ask about drills, tactics, or anything else.'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {coach.prompts.map(q => (
                  <TouchableOpacity key={q} onPress={() => send(q)} style={s.btnGhost}>
                    <Text style={[s.btnGhostText, { fontSize: 12 }]}>{q}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {history.map((m, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start', alignItems: 'flex-end', gap: 8 }}>
              {m.role === 'assistant' && (
                <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: coach.bgColor, borderWidth: 1, borderColor: coach.borderColor, justifyContent: 'center', alignItems: 'center' }}>
                  <Icon name={coach.emoji} size={15} color={coach.color} />
                </View>
              )}
              <View style={{ maxWidth: '78%', padding: 12, borderRadius: 14, backgroundColor: m.role === 'user' ? C.accentGlow : C.surface, borderWidth: 1, borderColor: m.role === 'user' ? C.accent + '66' : coach.borderColor }}>
                {m.role === 'user'
                  ? <Text style={{ fontSize: 13, color: C.text }}>{m.content}</Text>
                  : <CoachMsg text={m.content} animate={freshKey === `${active}:${i}`} />
                }
              </View>
            </View>
          ))}

          {loading && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: coach.bgColor, borderWidth: 1, borderColor: coach.borderColor, justifyContent: 'center', alignItems: 'center' }}>
                <Icon name={coach.emoji} size={15} color={coach.color} />
              </View>
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: coach.borderColor }}>
                <Text style={{ color: C.muted, fontSize: 13 }}>thinking…</Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Suggested questions stay available once a conversation exists */}
        {history.length > 0 && <PromptStrip prompts={coach.prompts} history={history} loading={loading} onPick={send} />}

        {/* Input bar */}
        <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg }}>
          <TextInput
            style={[s.input, { flex: 1, marginBottom: 0 }]}
            placeholder={`Ask ${coach.name}…`}
            placeholderTextColor={C.muted}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => send()}
            returnKeyType="send"
          />
          <TouchableOpacity
            onPress={() => send()}
            disabled={loading || !input.trim()}
            style={{ paddingHorizontal: 18, justifyContent: 'center', borderRadius: 10, backgroundColor: coach.color, opacity: (loading || !input.trim()) ? 0.4 : 1 }}
          >
            <Text style={{ fontWeight: '700', color: '#FFFFFF', fontSize: 14 }}>Send</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Root App ─────────────────────────────────────────────────────────────────

// ─── Guided demo tour ─────────────────────────────────────────────────────────
const TOUR = [
  { icon: 'ball', title: 'Welcome to AceME',
    body: 'AceME tracks your tennis and coaches you from your own numbers. This is a short tour of some sample data.' },
  { icon: 'plus', title: '1. Log your stats', tab: 'dashboard', place: 'top',
    body: 'After a match or practice, tap + Log. Pick win or loss and type the score. Stats are optional.' },
  { icon: 'chart', title: '2. See your game', tab: 'dashboard', place: 'bottom', idx: 0,
    body: 'Home shows your win rate, 1st serve %, and a skill chart so you can see what is working.' },
  { icon: 'list', title: '3. Match history', tab: 'history', place: 'bottom', idx: 1,
    body: 'Everything you log ends up here, so you can look back at how a match went.' },
  { icon: 'sparkle', title: '4. Get coach feedback', tab: 'coach', place: 'bottom', idx: 2,
    body: 'Tap Get my analysis. You get a technical read and a motivational one, based on your matches.' },
  { icon: 'chat', title: '5. Ask the coach anything', tab: 'chat', place: 'bottom', idx: 3,
    body: 'Ask about drills, tactics, or a loss you cannot shake. The coach has your match history.' },
  { icon: 'flag', title: 'Ready to track your game?', final: true,
    body: 'That was sample data. Create a free account to track your own.' },
];

function TourOverlay({ step, onNext, onSkip, onSignup }) {
  const t = TOUR[step];
  const desk = useDesk();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 550, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 550, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] });
  const shift   = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 10] });
  const isTop = t.place === 'top';
  const isBottom = t.place === 'bottom' && !desk;   // on desktop the nav lives in the top bar

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
      {isTop && (
        <Animated.View style={{
          position: 'absolute', top: desk ? 58 : 50, right: desk ? 'calc(max(0px, 50% - 512px) + 40px)' : 36,
          opacity, transform: [{ translateY: shift }],
        }}><Icon name="arrowUp" size={36} color={C.ball} stroke={3} /></Animated.View>
      )}
      {isBottom && (
        <Animated.View style={{
          position: 'absolute', bottom: 70, left: `${12.5 + 25 * t.idx}%`, marginLeft: -18,
          opacity,
          transform: [{ translateY: Animated.multiply(shift, -1) }],
        }}><Icon name="arrowDown" size={36} color={C.ball} stroke={3} /></Animated.View>
      )}

      <View style={[
        { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
        isTop ? { top: 108 } : isBottom ? { bottom: 125 } : desk && t.place ? { top: 100 } : { top: '30%' },
      ]}>
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 24, borderWidth: 1, borderColor: C.border, padding: 18, width: '100%', maxWidth: 440, ...SHADOW }}>
          <View style={{ marginBottom: 10 }}>{t.icon === 'ball' ? <BallMark size={40} /> : (
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.ball, alignItems: 'center', justifyContent: 'center' }}><Icon name={t.icon} size={22} /></View>
          )}</View>
          <Text style={{ color: C.accent, fontSize: 18, fontWeight: '800', marginBottom: 6 }}>{t.title}</Text>
          <Text style={{ color: C.text, fontSize: 14, lineHeight: 21, marginBottom: 14 }}>{t.body}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: C.muted, fontSize: 12 }}>{step + 1} of {TOUR.length}</Text>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              {!t.final && (
                <TouchableOpacity onPress={onSkip}><Text style={{ color: C.muted, fontSize: 13 }}>Skip</Text></TouchableOpacity>
              )}
              {t.final ? (
                <>
                  <TouchableOpacity onPress={onSkip} style={[s.btnSecondary, { paddingVertical: 9, paddingHorizontal: 14 }]}>
                    <Text style={{ color: C.textSoft, fontWeight: '700', fontSize: 13 }}>Keep exploring</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={onSignup} style={[s.btnPrimary, { paddingVertical: 9, paddingHorizontal: 14 }]}>
                    <Text style={[s.btnPrimaryText, { fontSize: 13 }]}>Create account</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity onPress={onNext} style={[s.btnPrimary, { paddingVertical: 9, paddingHorizontal: 18 }]}>
                  <Text style={[s.btnPrimaryText, { fontSize: 13 }]}>Next</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function AppInner({ onWide }) {
  const [screen, setScreen]   = useState('loading');  // loading | landing | auth | onboarding | reminders | app | log
  const [user, setUser]       = useState(null);
  const [matches, setMatches] = useState([]);
  const [activeTab, setTab]   = useState('dashboard');
  const [isDemo, setIsDemo]   = useState(false);
  const [pending, setPending] = useState(null); // { email, name } during onboarding
  const [tourStep, setTourStep] = useState(null); // null = tour not showing
  const [profile, setProfile]   = useState({});
  const profileRef = useRef({});
  profileRef.current = profile;
  const [editing, setEditing]   = useState(null); // { index, entry } while editing a past session
  const [saved, setSaved]       = useState(null); // { entry, before } after logging
  const [authNote, setAuthNote]  = useState(null); // { mode, err } shown on the auth screen
  const recoveryRef = useRef(RECOVERY_IN_URL);

  // Password-reset email link: Supabase signals it with a PASSWORD_RECOVERY event
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') { recoveryRef.current = true; setScreen('reset'); }
    });
    return () => data?.subscription?.unsubscribe();
  }, []);

  // Restore session on launch
  useEffect(() => {
    (async () => {
      // Expired / used reset link
      if (Platform.OS === 'web' && typeof window !== 'undefined' && /error_code=otp_expired|error=access_denied/.test(window.location.hash || '')) {
        try { window.history.replaceState(null, '', window.location.pathname); } catch {}
        setAuthNote({ mode: 'forgot', err: 'That reset link expired. Enter your email to get a new one.' });
        setScreen('auth');
        return;
      }
      if (recoveryRef.current) { setScreen('reset'); return; }
      const session = await db.getSession();
      if (session) {
        setUser({ email: session.email, name: session.name });
        setMatches(session.matches || []);
        setProfile(session.profile || {});
        setScreen('app');
      } else {
        setScreen('landing');
      }
    })();
  }, []);

  // Sync matches to Supabase whenever they change
  useEffect(() => {
    if (user && !isDemo) db.saveMatches(matches);
  }, [matches]);

  async function handleAuth({ email, name, matches: m, profile: pr, isNew }) {
    setProfile(pr || {});
    if (isNew) {
      setPending({ email, name });
      setMatches(m);
      setScreen('onboarding');
    } else {
      setUser({ email, name });
      setMatches(m);
      setIsDemo(false);
      setScreen('app');
    }
  }

  async function handleOnboarding(p) {
    const merged = { ...profile, ...p };
    setProfile(merged);
    await db.saveProfile(merged);
    setUser({ email: pending.email, name: pending.name });
    setIsDemo(false);
    setPending(null);
    setScreen(canOfferReminders() ? 'reminders' : 'app');
  }

  function handleDemo() {
    setUser({ email: 'demo@aceme.app', name: 'Demo Player' });
    setMatches(DEMO_MATCHES);
    setIsDemo(true);
    setScreen('app');
    setTab('dashboard');
    setTourStep(0);
  }

  function nextTour() {
    const n = tourStep + 1;
    if (n >= TOUR.length) { setTourStep(null); return; }
    if (TOUR[n].tab) setTab(TOUR[n].tab);
    setTourStep(n);
  }
  async function tourSignup() {
    setTourStep(null);
    await db.signOut();
    setUser(null); setMatches([]); setProfile({}); setIsDemo(false);
    setTab('dashboard');
    setScreen('auth');
  }

  async function finishReset() {
    recoveryRef.current = false;
    if (Platform.OS === 'web' && typeof window !== 'undefined') { try { window.history.replaceState(null, '', window.location.pathname); } catch {} }
    const session = await db.getSession();
    if (session) { setUser({ email: session.email, name: session.name }); setMatches(session.matches || []); setProfile(session.profile || {}); setIsDemo(false); setScreen('app'); }
    else setScreen('auth');
  }

  async function logout() {
    await db.signOut();
    setUser(null); setMatches([]); setProfile({}); setIsDemo(false); setTourStep(null);
    setScreen('landing'); setTab('dashboard');
  }

  function updateProfile(patch) {
    const next = { ...profileRef.current, ...patch };
    profileRef.current = next;
    setProfile(next);
    if (!isDemo) db.saveProfile(next);
  }
  function changeGoal(n) { updateProfile({ weeklyGoal: n }); }
  function saveChats(c) { updateProfile({ chats: c }); }
  function saveReport(r) {
    const old = profileRef.current.coachReports || [];
    updateProfile({ coachReports: [r, ...old].slice(0, 15) });
  }

  function saveEdit(data) {
    if (!editing) return;
    setMatches(prev => prev.map((m, i) => (i === editing.index ? data : m)));
    setEditing(null); setScreen('app'); setTab('history');
  }
  function deleteEntry() {
    if (!editing) return;
    setMatches(prev => prev.filter((_, i) => i !== editing.index));
    setEditing(null); setScreen('app'); setTab('history');
  }

  function addMatch(data) {
    setSaved({ entry: data, before: matches });
    setMatches(prev => [data, ...prev]);
    setScreen('saved'); setTab('dashboard');
  }

  // ── Render ────────────────────────────────────────────────────────────────
  useEffect(() => {
    // Opened from a link like /?log=1 (for example an iPhone Shortcut when you arrive at the court)
    if (screen !== 'app' || Platform.OS !== 'web' || typeof window === 'undefined') return;
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.get('log') === '1') {
        u.searchParams.delete('log');
        window.history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
        setScreen('log');
      }
    } catch (e) {}
  }, [screen]);
  const desk = useDesk();
  useLayoutEffect(() => { onWide && onWide(screen === 'app' || (desk && (screen === 'landing' || screen === 'auth' || screen === 'reset'))); }, [screen, desk]);
  const screenProps = { user, matches, isDemo, goal: profile.weeklyGoal || 3, onGoal: changeGoal, remind: profile.remind, onRemind: r => updateProfile({ remind: r }) };

  if (screen === 'loading') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <LoadingScreen />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'landing') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <LandingScreen onGetStarted={() => setScreen('auth')} onDemo={handleDemo} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'auth') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <AuthScreen onAuth={handleAuth} onBack={() => { setAuthNote(null); setScreen('landing'); }} initialMode={authNote?.mode} initialErr={authNote?.err} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'reset') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <ResetPasswordScreen onDone={finishReset} onBack={async () => { recoveryRef.current = false; await db.signOut(); setScreen('auth'); }} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'reminders') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <RemindersStep onDone={() => setScreen('app')} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'onboarding') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <OnboardingScreen name={pending?.name || ''} onComplete={handleOnboarding} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'log') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <LogScreen matches={matches} onSave={addMatch} onCancel={() => setScreen('app')} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'edit' && editing) return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <LogScreen matches={matches} initial={editing.entry} onSave={saveEdit} onDelete={deleteEntry} onCancel={() => { setEditing(null); setScreen('app'); setTab('history'); }} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'saved' && saved) return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="dark" />
        <SavedScreen
          entry={saved.entry} before={saved.before} goal={profile.weeklyGoal || 3}
          onDone={() => { setScreen('app'); setTab('dashboard'); }}
          onCoach={() => { setScreen('app'); setTab('coach'); }}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  // Main app
  const tabScreens = {
    dashboard: <DashboardScreen {...screenProps} onLog={() => setScreen('log')} onLogout={logout} />,
    history:   <HistoryScreen   matches={matches} onLog={() => setScreen('log')} onEdit={isDemo ? null : (i => { setEditing({ index: i, entry: matches[i] }); setScreen('edit'); })} />,
    coach:     <CoachScreen     user={user} matches={matches} isDemo={isDemo} reports={profile.coachReports || []} onSaveReport={saveReport} />,
    chat:      <ChatScreen      user={user} matches={matches} isDemo={isDemo} savedChats={profile.chats} onSaveChats={saveChats} />,
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={s.fill}>
        <SafeAreaView style={s.fill} edges={['top']}>
          {/* Top bar */}
          <View style={desk ? { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: C.border } : null}>
            <View style={[WRAP, s.topBar, desk && { paddingHorizontal: 24, paddingVertical: 12 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: desk ? 36 : 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <BallMark size={28} />
                  <Text style={[s.brandText, { fontSize: 22 }]}>AceME</Text>
                </View>
                {desk && <TopNav active={activeTab} onSelect={setTab} />}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <SoundToggle />
                <TouchableOpacity onPress={() => setScreen('log')} style={[s.btnPrimary, { paddingVertical: 9, paddingHorizontal: 20 }]}>
                  <Text style={[s.btnPrimaryText, { fontSize: 14 }]}>+ Log</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Active screen */}
          <View style={{ flex: 1 }}>
            {tabScreens[activeTab]}
          </View>

          {/* Bottom tab bar */}
          {!desk && <TabBar active={activeTab} onSelect={setTab} />}
          {tourStep !== null && (
            <TourOverlay step={tourStep} onNext={nextTour} onSkip={() => setTourStep(null)} onSignup={tourSignup} />
          )}
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

// ─── StyleSheet ───────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  goalBtn:     { width: 28, height: 28, borderRadius: 9, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  goalBtnText: { fontSize: 16, fontWeight: '800', color: C.ink, lineHeight: 18 },
  fill:           { flex: 1, backgroundColor: C.bg },
  center:         { justifyContent: 'center', alignItems: 'center' },

  // Brand / headings
  brandText:      { fontWeight: '700', color: C.ink, letterSpacing: -0.5, fontFamily: HEAD },

  // Cards
  card:           { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 18, ...SHADOW },

  // Inputs
  label:          { fontSize: 11, fontWeight: '700', color: C.textSoft, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 },
  input:          { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, borderRadius: 14, color: C.text, fontSize: 14, padding: 12, ...SHADOW },
  inputFocused:   { borderColor: C.accent, ...Platform.select({ web: { boxShadow: '0 0 0 3px rgba(29, 86, 176, 0.12)' }, default: {} }) },

  // Buttons
  btnPrimary:     { backgroundColor: C.ball, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center' },
  btnPrimaryText: { color: C.ink, fontWeight: '800', fontSize: 14 },
  btnSecondary:   { backgroundColor: '#FFFFFF', borderRadius: 18, paddingVertical: 13, paddingHorizontal: 20, alignItems: 'center', borderWidth: 1, borderColor: C.border, ...SHADOW },
  btnSecondaryText:{ color: C.ink, fontWeight: '700', fontSize: 14 },
  btnGhost:       { backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center', borderWidth: 1, borderColor: C.border, ...SHADOW },
  btnGhostText:   { color: C.textSoft, fontWeight: '700', fontSize: 13 },

  // Mode toggle (auth)
  modeToggle:     { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 18, padding: 4, marginBottom: 20, borderWidth: 1, borderColor: C.border, ...SHADOW },
  modeBtn:        { flex: 1, borderRadius: 14, paddingVertical: 9, alignItems: 'center' },
  modeBtnActive:  { backgroundColor: C.ball },
  modeBtnText:    { fontWeight: '800', fontSize: 13, color: C.muted },

  // Chip
  chip:           { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: '#FFFFFF' },
  chipText:       { fontSize: 13, fontWeight: '600', color: C.muted },

  // Stepper
  stepperRow:     { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.border, borderRadius: 14, backgroundColor: '#FFFFFF', overflow: 'hidden', ...SHADOW },
  stepBtn:        { paddingHorizontal: 14, paddingVertical: 9 },
  stepBtnText:    { fontSize: 20, color: C.accent, lineHeight: 24, fontWeight: '700' },

  // Bar
  barBg:          { backgroundColor: '#DCE5F0', borderRadius: 5, height: 8, overflow: 'hidden', flex: 1 },
  barFill:        { height: '100%', borderRadius: 5 },

  // Stat card
  statCard:       { flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 14, ...SHADOW },
  statLabel:      { fontSize: 11, color: C.muted, fontWeight: '700', marginBottom: 4 },
  statValue:      { fontSize: 28, fontWeight: '700', color: C.ink, lineHeight: 32, marginBottom: 2, fontVariant: ['tabular-nums'], fontFamily: HEAD },
  statSub:        { fontSize: 11, color: C.muted, fontWeight: '600' },

  // Step indicator

  // Radio row
  radioRow:       { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.border, backgroundColor: '#FFFFFF', marginBottom: 9 },
  radioRowActive: { borderColor: C.accent, backgroundColor: C.accentGlow },

  // Top bar
  topBar:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },

  // Tab bar (floating pill)
  tabBar:         { flexDirection: 'row', backgroundColor: C.ink, borderRadius: 32, marginHorizontal: 16, padding: 6 },
  tabItem:        { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: 26 },
  tabLabel:       { fontSize: 13, color: C.ink, fontWeight: '800' },

  // Misc
  sectionTitle:   { fontSize: 15, fontWeight: '700', color: C.text },
  betaBadge:      { paddingHorizontal: 12, paddingVertical: 3, backgroundColor: C.ball, borderRadius: 20 },
  topNavItem:     { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 38, borderRadius: 19 },
  topNavText:     { fontSize: 14, fontWeight: '700' },
});

/* ═══════════════════════════════════════════════════════════════
   tailwind.config.js
   ═══════════════════════════════════════════════════════════════
   /** @type {import('tailwindcss').Config} * /
   module.exports = {
     content: ['./App.{js,jsx,ts,tsx}'],
     presets: [require('nativewind/preset')],
     theme: {
       extend: {
         colors: {
           acme: {
             bg:          '#080c08',
             surface:     '#0f140f',
             card:        '#131a13',
             border:      '#1c2b1c',
             accent:      '#6dff4a',
             'accent-soft':'#4db82e',
             text:        '#dff0df',
             'text-soft': '#a8c4a8',
             muted:       '#5a7a5a',
             danger:      '#ff5f5f',
             warn:        '#ffbc4f',
             info:        '#4faaff',
             purple:      '#b46fff',
           },
         },
       },
     },
     plugins: [],
   };

   ═══════════════════════════════════════════════════════════════
   babel.config.js
   ═══════════════════════════════════════════════════════════════
   module.exports = api => {
     api.cache(true);
     return {
       presets: ['babel-preset-expo'],
       plugins: ['nativewind/babel'],
     };
   };
*/

// Centres the app in a phone-sized column on wide screens, full height always
export default function App() {
  const [wide, setWide] = useState(false);
  const desk = useDesk();
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!document.getElementById('aceme-fonts')) {
      const l = document.createElement('link');
      l.id = 'aceme-fonts'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap';
      document.head.appendChild(l);
    }
    if (!document.getElementById('aceme-manifest')) {
      const m = document.createElement('link'); m.id = 'aceme-manifest'; m.rel = 'manifest'; m.href = '/manifest.webmanifest'; document.head.appendChild(m);
      const a = document.createElement('link'); a.rel = 'apple-touch-icon'; a.href = '/apple-touch-icon.png'; document.head.appendChild(a);
      [['apple-mobile-web-app-capable', 'yes'], ['mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-title', 'AceME'], ['apple-mobile-web-app-status-bar-style', 'default']].forEach(([n, v]) => {
        const t = document.createElement('meta'); t.name = n; t.content = v; document.head.appendChild(t);
      });
    }
    if (!document.getElementById('aceme-global-css')) {
      const st = document.createElement('style'); st.id = 'aceme-global-css';
      st.textContent = `
        html, body { background-color: #F4F6F9; }
        input:-webkit-autofill, input:-webkit-autofill:hover, input:-webkit-autofill:focus, input:-webkit-autofill:active,
        textarea:-webkit-autofill, textarea:-webkit-autofill:hover, textarea:-webkit-autofill:focus {
          -webkit-box-shadow: 0 0 0 1000px #FFFFFF inset !important;
          box-shadow: 0 0 0 1000px #FFFFFF inset !important;
          -webkit-text-fill-color: #0F1B2D !important;
          caret-color: #0F1B2D;
          transition: background-color 9999s ease-out 0s;
        }`;
      document.head.appendChild(st);
    }
    const unlockAudio = () => { fx.unlock(); };
    ['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, { once: true, passive: true }));
    document.body.style.backgroundColor = '#F4F6F9';
    document.body.style.fontFamily = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', '#1D56B0');
  }, []);
  return (
    <View style={{
      flex: 1, alignItems: 'center', backgroundColor: C.bg,
      ...(Platform.OS === 'web' ? { height: '100dvh', minHeight: '100%' } : null),
    }}>
      <View style={[
        { flex: 1, width: '100%', backgroundColor: C.bg, overflow: 'hidden' },
        wide ? null : { maxWidth: MAX_W },
        !wide && desk ? { borderLeftWidth: 1, borderRightWidth: 1, borderColor: C.border } : null,
      ]}>
        <AppInner onWide={setWide} />
      </View>
    </View>
  );
}
