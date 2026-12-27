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

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, StyleSheet, Dimensions,
  Animated, FlatList, Pressable,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import Svg, { Polygon, Line, Circle, Text as SvgText } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';


// ─── Config ───────────────────────────────────────────────────────────────────
const SUPABASE_URL      = process.env.EXPO_PUBLIC_SUPABASE_URL      || '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const API_BASE          = process.env.EXPO_PUBLIC_API_URL           || '';
const USE_SUPABASE      = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

const supabase = USE_SUPABASE
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage:            AsyncStorage,
        autoRefreshToken:   true,
        persistSession:     true,
        detectSessionInUrl: false,
      },
    })
  : null;

// ─── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg:         '#080c08', surface:    '#0f140f', card:    '#131a13',
  border:     '#1c2b1c', borderHi:   '#2a402a',
  accent:     '#6dff4a', accentSoft: '#4db82e', accentGlow: 'rgba(109,255,74,0.12)',
  text:       '#dff0df', textSoft:   '#a8c4a8', muted:   '#5a7a5a',
  danger:     '#ff5f5f', warn:       '#ffbc4f', info:    '#4faaff', purple: '#b46fff',
};

// Cap width so desktop browsers show a centred phone-sized column
const MAX_W = 480;
const SW = Math.min(Dimensions.get('window').width, MAX_W);

// ─── Static data ──────────────────────────────────────────────────────────────
const SURFACES = [
  { label: '☀️ Outdoor Hard', value: 'Outdoor Hard' },
  { label: '🏠 Indoor Hard',  value: 'Indoor Hard'  },
];
const SC = { 'Outdoor Hard': C.info, 'Indoor Hard': C.accent };

const MATCH_FORMATS = [
  { value: 'standard',  label: 'Standard Sets',    desc: 'Best of 3 sets',      icon: '🎾' },
  { value: 'short',     label: 'Short Sets',        desc: 'First to 4 games',    icon: '⚡' },
  { value: 'pro',       label: 'Pro Set',           desc: 'First to 8 games',    icon: '🏆' },
  { value: 'tiebreak',  label: 'Match Tiebreak',    desc: '10-point tiebreak',   icon: '🎯' },
  { value: 'champions', label: 'Champions',         desc: 'No-ad / super TB',    icon: '👑' },
];

const PRACTICE_FOCUSES = [
  { value: 'serve',        label: '🎾 Serve'        },
  { value: 'return',       label: '↩️ Return'       },
  { value: 'groundstroke', label: '💥 Groundstrokes'},
  { value: 'net',          label: '🕸️ Net Play'     },
  { value: 'movement',     label: '🏃 Movement'     },
  { value: 'mental',       label: '🧠 Mental'       },
  { value: 'match-play',   label: '⚔️ Match Play'   },
  { value: 'fitness',      label: '💪 Fitness'      },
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
    return { email, name: u.name, matches: u.matches || [] };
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
};

const supaDb = {
  signUp: async (email, name, password) => {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
    if (error) throw new Error(error.message);
    if (!data.session) {
      throw new Error('Check your email to confirm your account, then log in. (Turn off "Confirm email" in Supabase to skip this.)');
    }
    await supabase.from('user_data').upsert({ user_id: data.user.id, name, matches: [], profile: {} });
    return { email, name, matches: [] };
  },
  signIn: async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    const name = data.user.user_metadata?.name || email;
    const { data: ud } = await supabase.from('user_data').select('matches').eq('user_id', data.user.id).maybeSingle();
    return { email, name, matches: ud?.matches || [] };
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
  signOut: async () => { await supabase.auth.signOut(); },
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
function scoreLabel(s) {
  if (s >= 90) return { label: 'Elite',             color: C.accent  };
  if (s >= 75) return { label: 'Strong',            color: C.info    };
  if (s >= 60) return { label: 'Average',           color: C.warn    };
  return              { label: 'Needs Improvement', color: C.danger  };
}

// Calls our own server (api/coach.js), which holds the Anthropic key.
async function callAI(system, messages) {
  const res = await fetch(`${API_BASE}/api/coach`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system, messages }),
  });
  let d;
  try { d = await res.json(); } catch { throw new Error('Coach is unavailable right now.'); }
  if (!res.ok || d.error) throw new Error(d.error || 'Coach is unavailable right now.');
  return d.text || 'No response.';
}

// ─── Reusable UI components ───────────────────────────────────────────────────

/** Tappable pill chip */
function Chip({ label, selected, onPress, color = C.accent }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        s.chip,
        selected && { borderColor: color, backgroundColor: color + '22' },
      ]}
    >
      <Text style={[s.chipText, selected && { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** +/− counter */
function Stepper({ label, value, onChange, min = 0, max = 999, unit = '' }) {
  return (
    <View>
      {label && <Text style={s.label}>{label}</Text>}
      <View style={s.stepperRow}>
        <TouchableOpacity style={s.stepBtn} onPress={() => onChange(Math.max(min, value - 1))}>
          <Text style={s.stepBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={s.stepVal}>{value}{unit}</Text>
        <TouchableOpacity style={s.stepBtn} onPress={() => onChange(Math.min(max, value + 1))}>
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
  const r     = size * 0.37;
  const ang   = i => (i * 2 * Math.PI) / n - Math.PI / 2;
  const pt    = (i, p) => [cx + r * p * Math.cos(ang(i)), cy + r * p * Math.sin(ang(i))];
  const poly  = keys.map((k, i) => pt(i, data[k] / 100));
  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <Svg width={size} height={size}>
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
        fill="rgba(109,255,74,0.1)" stroke={C.accent} strokeWidth="2"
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
function CoachMsg({ text, animate = false }) {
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
    if (/^\*\*(.+)\*\*$/.test(line)) { if (cur) sections.push(cur); cur = { title: line.replace(/\*\*/g,''), points: [] }; }
    else if (/^[-•]\s/.test(line) || /^\d+\.\s/.test(line)) { if (!cur) cur = { title: null, points: [] }; cur.points.push(line.replace(/^[-•\d.]\s*/,'').replace(/\*\*(.*?)\*\*/g,'$1')); }
    else if (line) { if (!cur) cur = { title: null, points: [] }; cur.points.push(line.replace(/\*\*(.*?)\*\*/g,'$1')); }
  }
  if (cur) sections.push(cur);

  return (
    <View>
      {sections.map((sec, si) => (
        <View key={si} style={{ marginBottom: sec.title ? 16 : 0 }}>
          {sec.title && (
            <Text style={{ fontSize: 10, color: C.accent, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
              {sec.title}
            </Text>
          )}
          {sec.points.map((p, pi) => (
            <View key={pi} style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: C.accent, marginTop: 6, flexShrink: 0 }} />
              <Text style={{ fontSize: 13, color: C.text, lineHeight: 20, flex: 1 }}>{p}</Text>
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
function Btn({ label, onPress, variant = 'primary', disabled, style: extraStyle, textStyle }) {
  const vs = { primary: s.btnPrimary, secondary: s.btnSecondary, ghost: s.btnGhost };
  const ts = { primary: s.btnPrimaryText, secondary: s.btnSecondaryText, ghost: s.btnGhostText };
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} style={[vs[variant], disabled && { opacity: 0.4 }, extraStyle]}>
      <Text style={[ts[variant], textStyle]}>{label}</Text>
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
  { id: 'dashboard', label: 'Home',    icon: '◈' },
  { id: 'history',   label: 'History', icon: '≡' },
  { id: 'coach',     label: 'Coach',   icon: '✦' },
  { id: 'chat',      label: 'Chat',    icon: '◎' },
];

function TabBar({ active, onSelect }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map(t => (
        <TouchableOpacity key={t.id} style={s.tabItem} onPress={() => onSelect(t.id)}>
          <Text style={[s.tabIcon, active === t.id && { color: C.accent }]}>{t.icon}</Text>
          <Text style={[s.tabLabel, active === t.id && { color: C.accent }]}>{t.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ─── Screen: Loading ──────────────────────────────────────────────────────────
function LoadingScreen() {
  return (
    <View style={[s.fill, s.center]}>
      <Text style={{ fontSize: 48, marginBottom: 12 }}>🎾</Text>
      <Text style={[s.brandText, { fontSize: 28 }]}>AceME</Text>
    </View>
  );
}

// ─── Screen: Landing ──────────────────────────────────────────────────────────
function LandingScreen({ onGetStarted, onDemo }) {
  const features = [
    { icon: '⚡', label: 'Match Tracking', desc: 'Log every match in seconds.' },
    { icon: '📊', label: 'Performance Stats', desc: 'Visual dashboards & skill radar.' },
    { icon: '🤖', label: 'AI Coaching', desc: 'Two coaches analyze your game.' },
    { icon: '💬', label: 'Ask Coach', desc: 'Chat anytime for drills & tips.' },
  ];
  return (
    <LinearGradient colors={[C.bg, C.surface, C.bg]} style={s.fill}>
      <ScrollView contentContainerStyle={{ padding: 28, paddingTop: 60, alignItems: 'center' }}>
        {/* Brand */}
        <View style={{ alignItems: 'center', marginBottom: 32 }}>
          <Text style={{ fontSize: 52, marginBottom: 8 }}>🎾</Text>
          <Text style={[s.brandText, { fontSize: 44, marginBottom: 6 }]}>AceME</Text>
          <View style={s.betaBadge}>
            <Text style={{ fontSize: 10, color: C.accent, fontWeight: '700', letterSpacing: 1 }}>BETA</Text>
          </View>
        </View>

        {/* Tagline */}
        <Text style={{ fontSize: 22, fontWeight: '700', color: C.text, textAlign: 'center', marginBottom: 10, lineHeight: 30 }}>
          Stop Losing{'\n'}
          <Text style={{ color: C.accent }}>The Same Way Twice</Text>
        </Text>
        <Text style={{ fontSize: 14, color: C.muted, textAlign: 'center', lineHeight: 22, marginBottom: 36, maxWidth: 300 }}>
          Track matches, spot patterns, and get AI coaching — so you know exactly what to fix.
        </Text>

        {/* CTAs */}
        <Btn label="Start Tracking Free →" onPress={onGetStarted} style={{ width: '100%', marginBottom: 12 }} />
        <Btn label="Explore Demo First" onPress={onDemo} variant="secondary" style={{ width: '100%', marginBottom: 32 }} />

        {/* Stats strip */}
        <Card style={{ flexDirection: 'row', padding: 0, overflow: 'hidden', width: '100%', marginBottom: 32 }}>
          {[{ num: '30s', label: 'to log' }, { num: '2', label: 'coaches' }, { num: '6', label: 'skills' }, { num: '0', label: 'cost' }].map((stat, i) => (
            <View key={stat.label} style={{ flex: 1, alignItems: 'center', padding: 14, borderRightWidth: i < 3 ? 1 : 0, borderRightColor: C.border }}>
              <Text style={{ fontWeight: '800', fontSize: 22, color: C.accent, fontVariant: ['tabular-nums'] }}>{stat.num}</Text>
              <Text style={{ fontSize: 10, color: C.muted, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.5 }}>{stat.label}</Text>
            </View>
          ))}
        </Card>

        {/* Feature grid */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%' }}>
          {features.map(f => (
            <Card key={f.label} style={{ width: (SW - 76) / 2, padding: 16 }}>
              <Text style={{ fontSize: 22, marginBottom: 6 }}>{f.icon}</Text>
              <Text style={{ fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 4 }}>{f.label}</Text>
              <Text style={{ fontSize: 11, color: C.muted, lineHeight: 16 }}>{f.desc}</Text>
            </Card>
          ))}
        </View>

        <Text style={{ fontSize: 11, color: C.muted, marginTop: 28 }}>🔒 Data stays on your device · 🆓 Always free</Text>
      </ScrollView>
    </LinearGradient>
  );
}

// ─── Screen: Auth (Login / Signup) ────────────────────────────────────────────
function AuthScreen({ onAuth, onBack }) {
  const [mode, setMode]     = useState('login');
  const [name, setName]     = useState('');
  const [email, setEmail]   = useState('');
  const [pw, setPw]         = useState('');
  const [showPw, setShowPw] = useState(false);
  const [err, setErr]       = useState('');
  const [loading, setLoad]  = useState(false);

  async function submit() {
    setErr(''); setLoad(true);
    const em = email.trim().toLowerCase();
    try {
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
      // Map Supabase error messages to friendly ones
      const msg = e.message || '';
      if (msg.includes('already registered')) setErr('Account already exists. Log in instead.');
      else if (msg.includes('Invalid login'))  setErr('Wrong email or password.');
      else if (msg.includes('not confirmed'))  setErr('Check your email to confirm your account.');
      else setErr(msg || 'Something went wrong. Try again.');
    } finally { setLoad(false); }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.fill}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }}>
        <TouchableOpacity onPress={onBack} style={{ marginBottom: 20 }}>
          <Text style={{ color: C.muted, fontSize: 13 }}>← Back</Text>
        </TouchableOpacity>

        {/* Brand */}
        <View style={{ alignItems: 'center', marginBottom: 28 }}>
          <Text style={{ fontSize: 40, marginBottom: 6 }}>🎾</Text>
          <Text style={[s.brandText, { fontSize: 32 }]}>AceME</Text>
          <Text style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Tennis Performance Tracker</Text>
        </View>

        {/* Mode toggle */}
        <View style={s.modeToggle}>
          {['login', 'signup'].map(m => (
            <TouchableOpacity key={m} style={[s.modeBtn, mode === m && s.modeBtnActive]} onPress={() => { setMode(m); setErr(''); }}>
              <Text style={[s.modeBtnText, mode === m && { color: '#060a06' }]}>{m === 'login' ? 'Log In' : 'Sign Up'}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Card style={{ padding: 22 }}>
          {mode === 'signup' && (
            <Field label="Your Name" placeholder="First name" value={name} onChangeText={setName} autoCapitalize="words" returnKeyType="next" />
          )}
          <Field label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" returnKeyType="next" />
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
              <Text style={{ color: C.muted }}>{showPw ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          {err ? <Text style={{ color: C.danger, fontSize: 12, marginBottom: 10 }}>⚠ {err}</Text> : null}

          <Btn label={loading ? '...' : mode === 'login' ? 'Log In' : 'Create Account'} onPress={submit} disabled={loading} style={{ marginTop: 4 }} />
        </Card>

        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 16, gap: 4 }}>
          <Text style={{ fontSize: 13, color: C.muted }}>
            {mode === 'login' ? 'No account? ' : 'Have an account? '}
          </Text>
          <TouchableOpacity onPress={() => { setMode(mode === 'login' ? 'signup' : 'login'); setErr(''); }}>
            <Text style={{ fontSize: 13, color: C.accent, fontWeight: '700' }}>
              {mode === 'login' ? 'Sign up free' : 'Log in'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Screen: Onboarding ───────────────────────────────────────────────────────
const DURATIONS = [
  { value: '<1',  label: 'Less than 1 year', icon: '🌱' },
  { value: '1-3', label: '1–3 years',        icon: '📈' },
  { value: '3-5', label: '3–5 years',        icon: '🎾' },
  { value: '5+',  label: '5+ years',         icon: '🏆' },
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
                <Text style={{ fontSize: 20, marginRight: 12 }}>{d.icon}</Text>
                <Text style={[{ fontSize: 14, fontWeight: '600', color: C.text }, dur === d.value && { color: C.accent }]}>{d.label}</Text>
                {dur === d.value && <Text style={{ marginLeft: 'auto', color: C.accent, fontWeight: '800' }}>✓</Text>}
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
              <Text style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>Skip — I don't know my UTR</Text>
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
        {step > 0 && <Btn label="← Back" onPress={() => setStep(p => p - 1)} variant="secondary" style={{ flex: 1 }} />}
        {step < 2
          ? <Btn label="Continue →" onPress={() => setStep(p => p + 1)} disabled={!canNext} style={{ flex: 2 }} />
          : <Btn label="Start Tracking →" onPress={() => onComplete({ duration: dur, utr: utr.trim() || null, skill })} style={{ flex: 2 }} />
        }
      </View>
    </ScrollView>
  );
}

// ─── Screen: Log Session (multi-step) ─────────────────────────────────────────
const BLANK = {
  sessionType:'match', date: new Date().toISOString().split('T')[0],
  opponent:'', surface:'Outdoor Hard', result:'W', score:'', format:'standard',
  gamesWon:0, gamesLost:0, breakPointsWon:0, netPointsWon:0,
  winners:0, errors:0, aces:0, dfs:0, firstServe:60,
  mood:'Good', utr:'',
  practiceDuration:60, practiceIntensity:'Medium', practiceFocus:[],
  practiceNotes:'', practiceDrillsCompleted:0, practiceRalliesHit:0,
  practiceFirstServesMade:0, practiceFirstServesAttempted:0,
};

function LogScreen({ onSave, onCancel }) {
  const [form, setForm] = useState({ ...BLANK });
  const [step, setStep] = useState(0);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const isPrac = form.sessionType === 'practice';
  const steps = isPrac ? ['Type','Details','Stats','Mood'] : ['Type','Result','Details','Stats','Mood'];
  const cStep = isPrac
    ? ['type','pdet','pstat','mood'][step]
    : ['type','result','details','stats','mood'][step];

  const toggleFocus = v => set('practiceFocus',
    form.practiceFocus.includes(v) ? form.practiceFocus.filter(x => x !== v) : [...form.practiceFocus, v],
  );

  function save() {
    const perfScore = calcScore(form);
    onSave({ ...form, perfScore });
  }

  return (
    <View style={[s.fill, { backgroundColor: C.bg }]}>
      {/* Header */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 12, borderBottomWidth: 1, borderBottomColor: C.border }}>
        <View>
          <Text style={[s.brandText, { fontSize: 24 }]}>{isPrac ? 'Log Practice' : 'Log Match'}</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>Step {step + 1} of {steps.length}</Text>
        </View>
        <TouchableOpacity onPress={onCancel} style={s.btnGhost}>
          <Text style={s.btnGhostText}>Cancel</Text>
        </TouchableOpacity>
      </View>

      {/* Step dots */}
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 8 }}>
        {steps.map((_, i) => (
          <React.Fragment key={i}>
            <TouchableOpacity onPress={() => i < step && setStep(i)}>
              <View style={[s.stepDot, i < step && s.stepDotDone, i === step && s.stepDotActive]}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: i < step ? '#060a06' : i === step ? C.accent : C.muted }}>
                  {i < step ? '✓' : i + 1}
                </Text>
              </View>
            </TouchableOpacity>
            {i < steps.length - 1 && <View style={[s.stepLine, i < step && { backgroundColor: C.accentSoft }]} />}
          </React.Fragment>
        ))}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>

          {/* Session type */}
          {cStep === 'type' && (
            <View style={{ gap: 12 }}>
              <Text style={s.sectionTitle}>What are you logging?</Text>
              {[{ v:'match',icon:'🎾',title:'Match',desc:'vs an opponent'},{v:'practice',icon:'🏋️',title:'Practice',desc:'Drills or training'}].map(o => (
                <TouchableOpacity key={o.v} onPress={() => set('sessionType', o.v)} style={[s.card, { padding: 18, borderColor: form.sessionType === o.v ? C.accent : C.border, backgroundColor: form.sessionType === o.v ? C.accentGlow : C.card }]}>
                  <Text style={{ fontSize: 26, marginBottom: 6 }}>{o.icon}</Text>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: form.sessionType === o.v ? C.accent : C.text, marginBottom: 2 }}>{o.title}</Text>
                  <Text style={{ fontSize: 12, color: C.muted }}>{o.desc}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Match result */}
          {cStep === 'result' && (
            <View>
              <Text style={[s.sectionTitle, { marginBottom: 16 }]}>How did it go?</Text>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {[{ label:'🏆 Win',v:'W'},{label:'😤 Loss',v:'L'}].map(o => (
                  <TouchableOpacity key={o.v} onPress={() => set('result', o.v)} style={{ flex:1, padding:18, borderRadius:12, alignItems:'center', borderWidth: 2, borderColor: form.result===o.v?(o.v==='W'?C.accent:C.danger):C.border, backgroundColor: form.result===o.v?(o.v==='W'?C.accentGlow:'rgba(255,95,95,0.1)'):C.surface }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: form.result===o.v?(o.v==='W'?C.accent:C.danger):C.muted }}>{o.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Match details */}
          {cStep === 'details' && (
            <View>
              <Text style={[s.sectionTitle, { marginBottom: 16 }]}>Match details</Text>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}><Field label="Opponent" placeholder="e.g. J. Smith" value={form.opponent} onChangeText={v => set('opponent', v)} /></View>
                <View style={{ flex: 1 }}><Field label="Score" placeholder="e.g. 6-4, 7-5" value={form.score} onChangeText={v => set('score', v)} /></View>
              </View>

              <SectionLabel>Match Format</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {MATCH_FORMATS.map(f => (
                  <TouchableOpacity key={f.value} onPress={() => set('format', f.value)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1.5, borderColor: form.format === f.value ? C.accent : C.border, backgroundColor: form.format === f.value ? C.accentGlow : C.surface }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: form.format === f.value ? C.accent : C.text }}>{f.icon} {f.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <SectionLabel>Surface</SectionLabel>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                {SURFACES.map(o => <Chip key={o.value} label={o.label} selected={form.surface === o.value} onPress={() => set('surface', o.value)} style={{ flex: 1 }} />)}
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}><Field label="Date" placeholder="YYYY-MM-DD" value={form.date} onChangeText={v => set('date', v)} /></View>
                <View style={{ flex: 1 }}><Field label="Opp. UTR (opt.)" placeholder="e.g. 8.5" value={form.utr} onChangeText={v => set('utr', v)} keyboardType="decimal-pad" /></View>
              </View>
            </View>
          )}

          {/* Match stats */}
          {cStep === 'stats' && !isPrac && (
            <View>
              <Text style={[s.sectionTitle, { marginBottom: 4 }]}>Match stats</Text>
              <Text style={{ color: C.muted, fontSize: 12, marginBottom: 16 }}>All optional — fill in what you remember</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {[
                  ['gamesWon','Games Won'],['gamesLost','Games Lost'],['winners','Winners'],
                  ['errors','Errors'],['breakPointsWon','Break Pts'],['netPointsWon','Net Pts'],
                  ['aces','Aces'],['dfs','Double Faults'],
                ].map(([k, label]) => (
                  <View key={k} style={{ width: (SW - 64) / 2 }}>
                    <Stepper label={label} value={form[k]} onChange={v => set(k, v)} />
                  </View>
                ))}
              </View>
              <View style={{ marginTop: 12 }}>
                <Stepper label="1st Serve %" value={form.firstServe} onChange={v => set('firstServe', v)} max={100} unit="%" />
              </View>
            </View>
          )}

          {/* Practice details */}
          {cStep === 'pdet' && (
            <View>
              <Text style={[s.sectionTitle, { marginBottom: 16 }]}>Practice details</Text>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Stepper label="Duration (min)" value={form.practiceDuration} onChange={v => set('practiceDuration', v)} min={5} max={300} unit=" min" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Intensity</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {['Low','Medium','High'].map(v => (
                      <TouchableOpacity key={v} onPress={() => set('practiceIntensity', v)} style={{ flex:1, paddingVertical:10, borderRadius:8, alignItems:'center', borderWidth:1.5, borderColor: form.practiceIntensity===v?C.accent:C.border, backgroundColor: form.practiceIntensity===v?C.accentGlow:C.surface }}>
                        <Text style={{ fontSize:11, fontWeight:'700', color: form.practiceIntensity===v?C.accent:C.muted }}>{v}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              <SectionLabel>Focus Areas</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {PRACTICE_FOCUSES.map(f => {
                  const sel = form.practiceFocus.includes(f.value);
                  return (
                    <TouchableOpacity key={f.value} onPress={() => toggleFocus(f.value)} style={{ paddingHorizontal:12, paddingVertical:6, borderRadius:8, borderWidth:1.5, borderColor: sel?C.accent:C.border, backgroundColor: sel?C.accentGlow:C.surface }}>
                      <Text style={{ fontSize:12, fontWeight:'600', color: sel?C.accent:C.muted }}>{f.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Field label="Notes (optional)" placeholder="What did you work on?" value={form.practiceNotes} onChangeText={v => set('practiceNotes', v)} multiline numberOfLines={3} style={{ height: 72, textAlignVertical: 'top' }} />
            </View>
          )}

          {/* Practice stats */}
          {cStep === 'pstat' && (
            <View>
              <Text style={[s.sectionTitle, { marginBottom: 14 }]}>Practice stats</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {[['practiceDrillsCompleted','Drills',99],['practiceRalliesHit','Rallies',999],['practiceFirstServesMade','1st Serves Made',500],['practiceFirstServesAttempted','1st Serves Attempted',500]].map(([k,label,max]) => (
                  <View key={k} style={{ width: (SW - 64) / 2 }}>
                    <Stepper label={label} value={form[k]} onChange={v => set(k, v)} max={max} />
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Mood */}
          {cStep === 'mood' && (
            <View>
              <Text style={[s.sectionTitle, { marginBottom: 16 }]}>How did you feel?</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
                {[['🔥 Great','Great'],['😊 Good','Good'],['😐 Okay','Okay'],['😴 Tired','Tired'],['😤 Poor','Poor']].map(([label, v]) => (
                  <Chip key={v} label={label} selected={form.mood === v} onPress={() => set('mood', v)} />
                ))}
              </View>

              {/* Summary card */}
              <Card style={{ padding: 16, backgroundColor: C.surface }}>
                <SectionLabel>Session Summary</SectionLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
                  {isPrac ? (
                    <>
                      <View><Text style={{ fontSize: 10, color: C.muted }}>Type</Text><Text style={{ color: C.purple, fontWeight: '700' }}>Practice</Text></View>
                      <View><Text style={{ fontSize: 10, color: C.muted }}>Duration</Text><Text style={{ color: C.text, fontWeight: '700' }}>{form.practiceDuration}min</Text></View>
                      <View><Text style={{ fontSize: 10, color: C.muted }}>Intensity</Text><Text style={{ color: C.text, fontWeight: '700' }}>{form.practiceIntensity}</Text></View>
                    </>
                  ) : (
                    <>
                      <View><Text style={{ fontSize: 10, color: C.muted }}>Result</Text><Text style={{ color: form.result === 'W' ? C.accent : C.danger, fontWeight: '700' }}>{form.result === 'W' ? 'Win' : 'Loss'}</Text></View>
                      {form.opponent && <View><Text style={{ fontSize: 10, color: C.muted }}>vs</Text><Text style={{ color: C.text, fontWeight: '700' }}>{form.opponent}</Text></View>}
                      {form.score && <View><Text style={{ fontSize: 10, color: C.muted }}>Score</Text><Text style={{ color: C.text, fontWeight: '700' }}>{form.score}</Text></View>}
                    </>
                  )}
                </View>
              </Card>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Nav buttons */}
      <View style={{ position:'absolute', bottom:0, left:0, right:0, padding:16, backgroundColor: C.bg, borderTopWidth:1, borderTopColor:C.border, flexDirection:'row', gap:10 }}>
        {step > 0 && <Btn label="← Back" onPress={() => setStep(p => p - 1)} variant="secondary" style={{ flex: 1 }} />}
        {step < steps.length - 1
          ? <Btn label="Continue →" onPress={() => setStep(p => p + 1)} style={{ flex: 2 }} />
          : <Btn label={isPrac ? 'Save Practice ✓' : 'Save Match ✓'} onPress={save} style={{ flex: 2 }} />
        }
      </View>
    </View>
  );
}

// ─── Screen: Dashboard ────────────────────────────────────────────────────────
function DashboardScreen({ user, matches, isDemo, onLog, onLogout }) {
  const matchOnly = matches.filter(m => m.sessionType !== 'practice');
  const wins      = matchOnly.filter(m => m.result === 'W').length;
  const losses    = matchOnly.length - wins;
  const avg = k   => matchOnly.length ? matchOnly.reduce((s, m) => s + (m[k] || 0), 0) / matchOnly.length : 0;
  const aFS = avg('firstServe'), aAce = avg('aces'), aW = avg('winners'), aE = avg('errors');

  const radar = matchOnly.length ? {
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

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
      {/* Header */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <View>
          <Text style={[s.brandText, { fontSize: 28 }]}>
            {matchOnly.length ? 'Dashboard' : `Hey, ${user.name} 👋`}
          </Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>
            {matches.length ? `${matches.length} session${matches.length > 1 ? 's' : ''} tracked` : 'Log your first session'}
          </Text>
        </View>
        <View style={{ gap: 6 }}>
          {isDemo && <View style={{ paddingHorizontal: 10, paddingVertical: 3, backgroundColor: 'rgba(255,188,79,0.12)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,188,79,0.3)' }}><Text style={{ fontSize: 10, color: C.warn, fontWeight: '700' }}>DEMO</Text></View>}
          <TouchableOpacity onPress={onLogout}><Text style={{ fontSize: 12, color: C.muted }}>Logout →</Text></TouchableOpacity>
        </View>
      </View>

      {!matchOnly.length ? (
        <View style={{ alignItems: 'center', paddingVertical: 60, gap: 16 }}>
          <Text style={{ fontSize: 52 }}>🎾</Text>
          <Text style={{ fontSize: 20, fontWeight: '700', color: C.text }}>No matches yet</Text>
          <Text style={{ fontSize: 13, color: C.muted, textAlign: 'center', maxWidth: 280, lineHeight: 20 }}>Log your first match and your stats, skill chart, and AI coaching will appear here.</Text>
          <Btn label="Log My First Match →" onPress={onLog} style={{ marginTop: 8 }} />
        </View>
      ) : (
        <>
          {/* Stat cards row 1 */}
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
            <View style={{ flex: 1 }}><StatCard label="Win Rate" value={`${Math.round((wins / matchOnly.length) * 100)}%`} sub={`${wins}W · ${losses}L`} icon="🏆" /></View>
            <View style={{ flex: 1 }}><StatCard label="1st Serve" value={`${aFS.toFixed(0)}%`} sub="average" color={C.warn} icon="🎯" /></View>
          </View>

          {/* Stat cards row 2 */}
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <View style={{ flex: 1 }}><StatCard label="Winners" value={aW.toFixed(0)} sub={`${aE.toFixed(0)} avg errors`} color={C.accentSoft} icon="✅" /></View>
            <Card style={{ flex: 1, padding: 18 }}>
              <Text style={s.statLabel}>Avg Score</Text>
              {avgScore !== null ? (
                <>
                  <Text style={[s.statValue, { color: avgSL.color }]}>{avgScore}<Text style={{ fontSize: 14, opacity: 0.6 }}>/100</Text></Text>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: avgSL.color }}>{avgSL.label}</Text>
                </>
              ) : <Text style={{ fontSize: 12, color: C.muted, lineHeight: 18 }}>Fill stats to see score</Text>}
            </Card>
          </View>

          {/* Radar */}
          {radar && (
            <Card style={{ padding: 18, marginBottom: 14, alignItems: 'center' }}>
              <SectionLabel>Skill Profile</SectionLabel>
              <RadarChart data={radar} />
            </Card>
          )}

          {/* Performance bars */}
          <Card style={{ padding: 18, marginBottom: 14 }}>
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
          </Card>

          {/* Recent form */}
          <Card style={{ padding: 18 }}>
            <SectionLabel>Recent Form</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {matchOnly.slice(0, 10).map((m, i) => (
                <View key={i} style={{ width: 32, height: 32, borderRadius: 8, justifyContent: 'center', alignItems: 'center', backgroundColor: m.result === 'W' ? C.accentGlow : 'rgba(255,95,95,0.1)', borderWidth: 1.5, borderColor: m.result === 'W' ? C.accent : C.danger }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: m.result === 'W' ? C.accent : C.danger }}>{m.result}</Text>
                </View>
              ))}
            </View>
          </Card>
        </>
      )}
    </ScrollView>
  );
}

// ─── Screen: History ──────────────────────────────────────────────────────────
function HistoryScreen({ matches, onLog }) {
  const fmtLabel = v => MATCH_FORMATS.find(f => f.value === v)?.label || v;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 8 }}>
        <View>
          <Text style={[s.brandText, { fontSize: 26 }]}>Match History</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>{matches.length} session{matches.length !== 1 ? 's' : ''}</Text>
        </View>
        <Btn label="+ New" onPress={onLog} style={{ paddingHorizontal: 16, paddingVertical: 9 }} textStyle={{ fontSize: 13 }} />
      </View>

      {matches.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 36 }}>📋</Text>
          <Text style={{ color: C.muted, fontSize: 14 }}>No sessions logged yet</Text>
          <Btn label="Log a Session" onPress={onLog} />
        </View>
      ) : (
        <FlatList
          data={matches}
          keyExtractor={(_, i) => i.toString()}
          contentContainerStyle={{ padding: 16, gap: 8 }}
          renderItem={({ item: m }) => {
            const isPrac = m.sessionType === 'practice';
            const sl = m.perfScore != null ? scoreLabel(m.perfScore) : null;
            return (
              <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {/* Badge */}
                <View style={{ width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: isPrac ? 'rgba(180,111,255,0.12)' : m.result === 'W' ? C.accentGlow : 'rgba(255,95,95,0.1)', borderWidth: 1.5, borderColor: isPrac ? C.purple : m.result === 'W' ? C.accent : C.danger }}>
                  <Text style={{ fontSize: isPrac ? 16 : 12, fontWeight: '800', color: isPrac ? C.purple : m.result === 'W' ? C.accent : C.danger }}>{isPrac ? '🏋️' : m.result}</Text>
                </View>

                {/* Info */}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 2 }}>
                    {isPrac ? `Practice · ${m.practiceIntensity}` : `vs ${m.opponent}`}
                  </Text>
                  <Text style={{ fontSize: 11, color: C.muted }}>
                    {m.date} · {m.mood}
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
                    : [['W', m.winners, C.accentSoft], ['E', m.errors, C.danger]].map(([l, v, c]) => (
                        <View key={l} style={{ alignItems: 'center' }}>
                          <Text style={{ fontWeight: '800', fontSize: 15, color: c, fontVariant: ['tabular-nums'] }}>{v}</Text>
                          <Text style={{ fontSize: 9, color: C.muted, fontWeight: '600' }}>{l}</Text>
                        </View>
                      ))}
                </View>
              </Card>
            );
          }}
        />
      )}
    </View>
  );
}

// ─── Screen: AI Coach (analysis) ─────────────────────────────────────────────
function CoachScreen({ user, matches }) {
  const [analysis, setAnalysis]   = useState(null);
  const [loading, setLoading]     = useState(false);
  const matchOnly = matches.filter(m => m.sessionType !== 'practice');
  const wins      = matchOnly.filter(m => m.result === 'W').length;
  const losses    = matchOnly.length - wins;
  const avg = k   => matchOnly.length ? matchOnly.reduce((s, m) => s + (m[k] || 0), 0) / matchOnly.length : 0;
  const aFS = avg('firstServe'), aW = avg('winners'), aE = avg('errors');

  const summary = matches.map(m => {
    if (m.sessionType === 'practice') return `${m.date}: PRACTICE ${m.practiceDuration}min ${m.practiceIntensity} Focus:${m.practiceFocus?.join(',')||'general'}`;
    return `${m.date}: vs ${m.opponent} ${m.result} ${m.score} W:${m.winners} E:${m.errors} 1st:${m.firstServe}%`;
  }).join('\n');

  async function analyze() {
    setLoading(true); setAnalysis(null);
    try {
      const text = await callAI(
        'You are a straight-talking tennis coach. Every bullet under 18 words.',
        [{ role: 'user', content: `Sessions:\n${summary}\n\nStats: ${wins}W/${losses}L, 1st:${aFS.toFixed(0)}%, W:${aW.toFixed(0)}, E:${aE.toFixed(0)}\n\n**Insights**\n- [3 data-backed insights]\n\n**Key Weakness**\n- [biggest problem]\n\n**Training Drills**\n- [3 drills with reps]` }],
      );
      setAnalysis(text);
    } catch (e) { setAnalysis(`**Error**\n- ${e.message || 'Connection failed.'}`); }
    setLoading(false);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Text style={[s.brandText, { fontSize: 28, marginBottom: 4 }]}>AI Coach</Text>
      <Text style={{ color: C.muted, fontSize: 13, marginBottom: 20 }}>Personalized analysis from your match history</Text>

      {!matchOnly.length ? (
        <Card style={{ padding: 40, alignItems: 'center' }}>
          <Text style={{ fontSize: 36, marginBottom: 12 }}>🏆</Text>
          <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center' }}>Log at least one match to get coached.</Text>
        </Card>
      ) : (
        <>
          <Btn label={loading ? 'Analyzing…' : '✦ Get My Analysis'} onPress={analyze} disabled={loading} style={{ marginBottom: 20 }} />

          {loading && (
            <Card style={{ padding: 24, alignItems: 'center' }}>
              <Text style={{ fontSize: 28, marginBottom: 8 }}>🎾</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>Reviewing your game…</Text>
            </Card>
          )}

          {analysis && !loading && (
            <Card style={{ padding: 22 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <Text style={{ fontSize: 10, color: C.accent, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>Coach Report</Text>
                <Text style={{ fontSize: 10, color: C.muted }}>{new Date().toLocaleDateString()}</Text>
              </View>
              <CoachMsg text={analysis} animate />
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}

// ─── Screen: Ask Coach (chat) ─────────────────────────────────────────────────
const COACHES = {
  tech: {
    id:'tech', name:'Technical', emoji:'📋', tagline:'Structured · Data-driven',
    color: C.info, bgColor: 'rgba(79,170,255,0.1)', borderColor: 'rgba(79,170,255,0.35)',
    prompts: ['Break down my game from the data','What patterns in my losses?','Give me a practice plan','How do I cut errors?'],
    sys: (name, sl, hist) => `You are a technical tennis coach. Player: ${name}. Stats: ${sl}. ${hist}. Be precise, max 4 bullets under 20 words.`,
  },
  moti: {
    id:'moti', name:'Motivational', emoji:'🔥', tagline:'Encouraging · Real talk',
    color: '#ff8c4f', bgColor: 'rgba(255,140,79,0.1)', borderColor: 'rgba(255,140,79,0.35)',
    prompts: ['Am I improving over time?','How to play more consistently?','How to stay focused under pressure?','How to enjoy the game more?'],
    sys: (name, sl, hist) => `You are a motivating tennis coach. Player: ${name}. Stats: ${sl}. ${hist}. Be encouraging, max 4 bullets under 18 words.`,
  },
};

function ChatScreen({ user, matches }) {
  const [active, setActive]         = useState('tech');
  const [histories, setHistories]   = useState({ tech: [], moti: [] });
  const [input, setInput]           = useState('');
  const [loading, setLoad]          = useState(false);
  const scrollRef = useRef(null);
  const coach = COACHES[active];
  const history = histories[active];
  const setHistory = fn => setHistories(p => ({ ...p, [active]: typeof fn === 'function' ? fn(p[active]) : fn }));

  const matchOnly = matches.filter(m => m.sessionType !== 'practice');
  const wins = matchOnly.filter(m => m.result === 'W').length;
  const avg = k => matchOnly.length ? matchOnly.reduce((s, m) => s + (m[k] || 0), 0) / matchOnly.length : 0;
  const sl = matchOnly.length ? `${wins}W/${matchOnly.length - wins}L, 1st:${avg('firstServe').toFixed(0)}%, W:${avg('winners').toFixed(0)}, E:${avg('errors').toFixed(0)}` : 'No matches yet';
  const hist = matches.length ? `Sessions: ${matches.slice(0,5).map(m=>m.sessionType==='practice'?`Practice ${m.practiceDuration}min`:`vs ${m.opponent} ${m.result}`).join(', ')}` : '';

  async function send(override) {
    const msg = override ?? input;
    if (!msg.trim()) return;
    const next = [...history, { role: 'user', content: msg }];
    setHistory(next); setInput(''); setLoad(true);
    try {
      const text = await callAI(coach.sys(user.name, sl, hist), next.map(m => ({ role: m.role, content: m.content })));
      setHistory([...next, { role: 'assistant', content: text }]);
    } catch (e) {
      setHistory([...next, { role: 'assistant', content: `**Error**\n- ${e.message}` }]);
    }
    setLoad(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }} keyboardVerticalOffset={80}>
      <View style={{ flex: 1 }}>
        {/* Coach picker */}
        <View style={{ flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 8 }}>
          {Object.values(COACHES).map(c => (
            <TouchableOpacity key={c.id} onPress={() => { setActive(c.id); setInput(''); }} style={{ flex:1, flexDirection:'row', alignItems:'center', gap:8, padding:12, borderRadius:12, borderWidth:1.5, borderColor: active===c.id?c.color:C.border, backgroundColor: active===c.id?c.bgColor:C.card }}>
              <Text style={{ fontSize: 18 }}>{c.emoji}</Text>
              <View>
                <Text style={{ fontSize: 12, fontWeight: '700', color: active === c.id ? c.color : C.text }}>{c.name}</Text>
                <Text style={{ fontSize: 9, color: C.muted }}>{c.tagline}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Messages */}
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 20 }}>
          {history.length === 0 && (
            <View style={{ alignItems: 'center', paddingTop: 40, gap: 12 }}>
              <Text style={{ fontSize: 36 }}>{coach.emoji}</Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: coach.color }}>{coach.name} Coach</Text>
              <Text style={{ fontSize: 12, color: C.muted, marginBottom: 16 }}>{matchOnly.length ? 'Ready to talk about your game.' : 'Ask general questions.'}</Text>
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
                  <Text style={{ fontSize: 14 }}>{coach.emoji}</Text>
                </View>
              )}
              <View style={{ maxWidth: SW * 0.75, padding: 12, borderRadius: 14, backgroundColor: m.role === 'user' ? C.accentGlow : C.surface, borderWidth: 1, borderColor: m.role === 'user' ? C.accent + '66' : coach.borderColor }}>
                {m.role === 'user'
                  ? <Text style={{ fontSize: 13, color: C.text }}>{m.content}</Text>
                  : <CoachMsg text={m.content} animate={i === history.length - 1} />
                }
              </View>
            </View>
          ))}

          {loading && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: coach.bgColor, borderWidth: 1, borderColor: coach.borderColor, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: 14 }}>{coach.emoji}</Text>
              </View>
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: coach.borderColor }}>
                <Text style={{ color: C.muted, fontSize: 13 }}>thinking…</Text>
              </View>
            </View>
          )}
        </ScrollView>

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
            <Text style={{ fontWeight: '700', color: '#060a06', fontSize: 14 }}>Send</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Screen: Video Analysis (Coming Soon) ─────────────────────────────────────
function VideoScreen() {
  const features = [
    { icon: '🎾', title: 'Stroke Detection',    desc: 'Forehand, backhand, serve, volley recognition.' },
    { icon: '👟', title: 'Footwork Analysis',   desc: 'Court coverage and recovery speed scored.'       },
    { icon: '📐', title: 'Court Positioning',   desc: 'Heatmaps of where you spend time in rallies.'   },
    { icon: '🤖', title: 'AI Coaching Notes',   desc: 'Personalized tips based on your footage.'       },
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <Text style={[s.brandText, { fontSize: 28 }]}>Video Analysis</Text>
        <View style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(180,111,255,0.12)', borderRadius: 12, borderWidth: 1, borderColor: C.purple + '44' }}>
          <Text style={{ fontSize: 10, fontWeight: '700', color: C.purple }}>COMING SOON</Text>
        </View>
      </View>
      <Text style={{ color: C.muted, fontSize: 13, marginBottom: 20 }}>Upload match footage for AI-powered stroke breakdowns</Text>

      <LinearGradient colors={[C.card, C.surface]} style={[s.card, { padding: 32, alignItems: 'center', marginBottom: 16, borderColor: C.purple + '33' }]}>
        <Text style={{ fontSize: 48, marginBottom: 12 }}>🎥</Text>
        <Text style={{ fontSize: 20, fontWeight: '700', color: C.text, marginBottom: 8, textAlign: 'center' }}>AI Gameplay Analyzer</Text>
        <Text style={{ fontSize: 13, color: C.textSoft, textAlign: 'center', lineHeight: 20, marginBottom: 8 }}>
          Upload video from your camera roll and let AI break down your strokes, footwork, and court positioning.
        </Text>
        <Text style={{ fontSize: 12, color: C.muted, textAlign: 'center', marginBottom: 24 }}>We're building this now — coming soon.</Text>
        <View style={{ paddingHorizontal: 22, paddingVertical: 12, borderRadius: 10, backgroundColor: 'rgba(180,111,255,0.12)', borderWidth: 1, borderColor: C.purple + '44', opacity: 0.6 }}>
          <Text style={{ fontWeight: '700', color: C.purple }}>🎥 Analyze My Footage</Text>
        </View>
      </LinearGradient>

      <Text style={[s.label, { marginBottom: 12 }]}>What You'll Get</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {features.map(f => (
          <Card key={f.title} style={{ width: (SW - 42) / 2, padding: 14, opacity: 0.7 }}>
            <Text style={{ fontSize: 20, marginBottom: 6 }}>{f.icon}</Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: C.text, marginBottom: 4 }}>{f.title}</Text>
            <Text style={{ fontSize: 11, color: C.muted, lineHeight: 15 }}>{f.desc}</Text>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

// ─── Root App ─────────────────────────────────────────────────────────────────

// ─── Guided demo tour ─────────────────────────────────────────────────────────
const TOUR = [
  { icon: '🎾', title: 'Welcome to AceME',
    body: 'AceME is a tennis performance tracker. Log your matches and practices, see what is working, and get AI coaching to fix what is not. Quick tour: 6 taps.' },
  { icon: '➕', title: '1. Log your stats', tab: 'dashboard', place: 'top',
    body: 'After every match or practice, tap + Log. It takes about 30 seconds: score, winners, errors, first serve %.' },
  { icon: '📊', title: '2. See your game', tab: 'dashboard', place: 'bottom', idx: 0,
    body: 'Home shows your win rate, serve %, and a skill radar so you can spot weak spots fast.' },
  { icon: '📅', title: '3. Match history', tab: 'history', place: 'bottom', idx: 1,
    body: 'Every match and practice you logged, in one list. Look back at what you did and how it went.' },
  { icon: '🧠', title: '4. Get coach feedback', tab: 'coach', place: 'bottom', idx: 2,
    body: 'Tap Get My Analysis. A Technical coach and a Motivational coach break down your matches.' },
  { icon: '💬', title: '5. Ask the coach anything', tab: 'chat', place: 'bottom', idx: 3,
    body: 'Chat about drills, strategy, or a tough loss. Your coach knows your match history.' },
  { icon: '🚀', title: 'Ready to track your game?', final: true,
    body: 'You are looking at sample data. Make a free account to track your own matches.' },
];

function TourOverlay({ step, onNext, onSkip, onSignup }) {
  const t = TOUR[step];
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
  const isBottom = t.place === 'bottom';

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
      {isTop && (
        <Animated.Text style={{
          position: 'absolute', top: 50, right: 36, fontSize: 36, color: C.accent,
          opacity, transform: [{ translateY: shift }],
        }}>▲</Animated.Text>
      )}
      {isBottom && (
        <Animated.Text style={{
          position: 'absolute', bottom: 70, left: `${12.5 + 25 * t.idx}%`, marginLeft: -15,
          fontSize: 36, color: C.accent, opacity,
          transform: [{ translateY: Animated.multiply(shift, -1) }],
        }}>▼</Animated.Text>
      )}

      <View style={[
        { position: 'absolute', left: 16, right: 16 },
        isTop ? { top: 108 } : isBottom ? { bottom: 125 } : { top: '30%' },
      ]}>
        <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.accent, padding: 18 }}>
          <Text style={{ fontSize: 28, marginBottom: 6 }}>{t.icon}</Text>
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
                  <TouchableOpacity onPress={onSkip} style={[s.btnPrimary, { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.border, paddingVertical: 9, paddingHorizontal: 14 }]}>
                    <Text style={{ color: C.textSoft, fontWeight: '700', fontSize: 13 }}>Keep exploring</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={onSignup} style={[s.btnPrimary, { paddingVertical: 9, paddingHorizontal: 14 }]}>
                    <Text style={[s.btnPrimaryText, { fontSize: 13 }]}>Create account</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity onPress={onNext} style={[s.btnPrimary, { paddingVertical: 9, paddingHorizontal: 18 }]}>
                  <Text style={[s.btnPrimaryText, { fontSize: 13 }]}>Next →</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function AppInner() {
  const [screen, setScreen]   = useState('loading');  // loading | landing | auth | onboarding | app | log
  const [user, setUser]       = useState(null);
  const [matches, setMatches] = useState([]);
  const [activeTab, setTab]   = useState('dashboard');
  const [isDemo, setIsDemo]   = useState(false);
  const [pending, setPending] = useState(null); // { email, name } during onboarding
  const [tourStep, setTourStep] = useState(null); // null = tour not showing

  // Restore session on launch
  useEffect(() => {
    (async () => {
      const session = await db.getSession();
      if (session) {
        setUser({ email: session.email, name: session.name });
        setMatches(session.matches || []);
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

  async function handleAuth({ email, name, matches: m, isNew }) {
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

  async function handleOnboarding(profile) {
    await db.saveProfile(profile);
    setUser({ email: pending.email, name: pending.name });
    setIsDemo(false);
    setPending(null);
    setScreen('app');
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
    setUser(null); setMatches([]); setIsDemo(false);
    setTab('dashboard');
    setScreen('auth');
  }

  async function logout() {
    await db.signOut();
    setUser(null); setMatches([]); setIsDemo(false); setTourStep(null);
    setScreen('landing'); setTab('dashboard');
  }

  function addMatch(data) {
    setMatches(prev => [data, ...prev]);
    setScreen('app'); setTab('dashboard');
  }

  // ── Render ────────────────────────────────────────────────────────────────
  const screenProps = { user, matches, isDemo };

  if (screen === 'loading') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="light" />
        <LoadingScreen />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'landing') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="light" />
        <LandingScreen onGetStarted={() => setScreen('auth')} onDemo={handleDemo} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'auth') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="light" />
        <AuthScreen onAuth={handleAuth} onBack={() => setScreen('landing')} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'onboarding') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="light" />
        <OnboardingScreen name={pending?.name || ''} onComplete={handleOnboarding} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (screen === 'log') return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <StatusBar style="light" />
        <LogScreen onSave={addMatch} onCancel={() => setScreen('app')} />
      </SafeAreaView>
    </SafeAreaProvider>
  );

  // Main app
  const tabScreens = {
    dashboard: <DashboardScreen {...screenProps} onLog={() => setScreen('log')} onLogout={logout} />,
    history:   <HistoryScreen   matches={matches} onLog={() => setScreen('log')} />,
    coach:     <CoachScreen     user={user} matches={matches} />,
    chat:      <ChatScreen      user={user} matches={matches} />,
    video:     <VideoScreen />,
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <LinearGradient colors={[C.bg, C.surface, C.bg]} style={s.fill}>
        <SafeAreaView style={s.fill} edges={['top']}>
          {/* Top bar */}
          <View style={s.topBar}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 20 }}>🎾</Text>
              <Text style={[s.brandText, { fontSize: 20 }]}>AceME</Text>
            </View>
            <TouchableOpacity onPress={() => setScreen('log')} style={s.btnPrimary}>
              <Text style={[s.btnPrimaryText, { fontSize: 13 }]}>+ Log</Text>
            </TouchableOpacity>
          </View>

          {/* Active screen */}
          <View style={{ flex: 1 }}>
            {tabScreens[activeTab]}
          </View>

          {/* Bottom tab bar */}
          <TabBar active={activeTab} onSelect={setTab} />
          {tourStep !== null && (
            <TourOverlay step={tourStep} onNext={nextTour} onSkip={() => setTourStep(null)} onSignup={tourSignup} />
          )}
        </SafeAreaView>
      </LinearGradient>
    </SafeAreaProvider>
  );
}

// ─── StyleSheet ───────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  fill:           { flex: 1, backgroundColor: C.bg },
  center:         { justifyContent: 'center', alignItems: 'center' },

  // Brand
  brandText:      { fontWeight: '900', color: C.accent, letterSpacing: 1 },

  // Cards
  card:           { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 18 },

  // Inputs
  label:          { fontSize: 11, fontWeight: '700', color: C.textSoft, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 },
  input:          { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 10, color: C.text, fontSize: 14, padding: 12 },
  inputFocused:   { borderColor: C.accent },

  // Buttons
  btnPrimary:     { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 22, alignItems: 'center' },
  btnPrimaryText: { color: '#060a06', fontWeight: '700', fontSize: 14 },
  btnSecondary:   { backgroundColor: 'transparent', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 20, alignItems: 'center', borderWidth: 1, borderColor: C.border },
  btnSecondaryText:{ color: C.textSoft, fontWeight: '600', fontSize: 14 },
  btnGhost:       { backgroundColor: 'transparent', borderRadius: 8, paddingVertical: 7, paddingHorizontal: 14, alignItems: 'center', borderWidth: 1, borderColor: C.border },
  btnGhostText:   { color: C.muted, fontWeight: '600', fontSize: 13 },

  // Mode toggle (auth)
  modeToggle:     { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 10, padding: 4, marginBottom: 20, borderWidth: 1, borderColor: C.border },
  modeBtn:        { flex: 1, borderRadius: 8, paddingVertical: 9, alignItems: 'center' },
  modeBtnActive:  { backgroundColor: C.accent },
  modeBtnText:    { fontWeight: '700', fontSize: 13, color: C.muted },

  // Chip
  chip:           { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface },
  chipText:       { fontSize: 13, fontWeight: '500', color: C.muted },

  // Stepper
  stepperRow:     { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.border, borderRadius: 10, backgroundColor: C.surface, overflow: 'hidden' },
  stepBtn:        { paddingHorizontal: 14, paddingVertical: 9 },
  stepBtnText:    { fontSize: 20, color: C.muted, lineHeight: 24 },
  stepVal:        { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: C.text },

  // Bar
  barBg:          { backgroundColor: C.border, borderRadius: 4, height: 5, overflow: 'hidden', flex: 1 },
  barFill:        { height: '100%', borderRadius: 4 },

  // Stat card
  statCard:       { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 18 },
  statLabel:      { fontSize: 10, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: '700', marginBottom: 6 },
  statValue:      { fontSize: 30, fontWeight: '800', color: C.accent, lineHeight: 34, marginBottom: 2, fontVariant: ['tabular-nums'] },
  statSub:        { fontSize: 11, color: C.muted, fontWeight: '500' },

  // Step indicator
  stepDot:        { width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: C.border, backgroundColor: C.surface },
  stepDotActive:  { borderColor: C.accent, backgroundColor: C.accentGlow },
  stepDotDone:    { borderColor: C.accentSoft, backgroundColor: C.accentSoft },
  stepLine:       { flex: 1, height: 2, backgroundColor: C.border },

  // Radio row
  radioRow:       { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 10, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.surface, marginBottom: 9 },
  radioRowActive: { borderColor: C.accent, backgroundColor: C.accentGlow },

  // Top bar
  topBar:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border },

  // Tab bar
  tabBar:         { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 8 },
  tabItem:        { flex: 1, alignItems: 'center', paddingVertical: 4 },
  tabIcon:        { fontSize: 18, color: C.muted, marginBottom: 2 },
  tabLabel:       { fontSize: 10, color: C.muted, fontWeight: '600' },

  // Misc
  sectionTitle:   { fontSize: 15, fontWeight: '700', color: C.text },
  betaBadge:      { marginTop: 6, paddingHorizontal: 12, paddingVertical: 3, backgroundColor: C.accentGlow, borderRadius: 20, borderWidth: 1, borderColor: C.accent + '44' },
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
  return (
    <View style={{
      flex: 1, alignItems: 'center', backgroundColor: '#000',
      ...(Platform.OS === 'web' ? { height: '100dvh', minHeight: '100%' } : null),
    }}>
      <View style={{ flex: 1, width: '100%', maxWidth: MAX_W, backgroundColor: C.bg, overflow: 'hidden' }}>
        <AppInner />
      </View>
    </View>
  );
}
