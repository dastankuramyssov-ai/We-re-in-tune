/* We're in tune: the big screen. It runs the song, keeps the lives and decides the result. */
(function () {
'use strict';
const $ = i => document.getElementById(i), G = window.Game, L = window.Lib, C = G.COLORS;
const MAXTEAM = 8, TRAVEL = 4;
const INK = '#16243F', FROST = '#9DB7C9', SNOW = '#F7FBFD';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- settings ---------- */
const DEF = { song: 'jingle', lives: 5, win: 0.4, speed: 1, vol: 0.8, sync: 0 };
let set = Object.assign({}, DEF); try { Object.assign(set, JSON.parse(G.store.get('wit_set') || '{}')); } catch (e) {}
const SPEEDS = [1, 1.5, 2, 3], pct = v => Math.round(v * 100) + '%';
if (!SPEEDS.includes(set.speed)) set.speed = 1;
const keep = () => G.store.set('wit_set', JSON.stringify(set));
const songLists = document.querySelectorAll('.songs'), speedBars = document.querySelectorAll('.seg'); // Settings and the check-in screen show the same choice
songLists.forEach(l => { Object.keys(G.SONGS).forEach(k => l.add(new Option(G.SONGS[k].title, k))); l.add(new Option('Your own song', 'own')); });
if (!G.SONGS[set.song] && set.song !== 'own') set.song = DEF.song;
speedBars.forEach(bar => SPEEDS.forEach(v => { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.textContent = pct(v); b.dataset.v = v; b.onclick = () => { set.speed = v; keep(); chosen(); if (want) hear(true); }; bar.append(b); }));
const show = { lives: v => v == 1 ? '1, perfect' : v, win: v => '±' + (+v).toFixed(2) + ' s', vol: v => Math.round(v * 100) + '%',
  sync: v => +v === 0 ? '0' : Math.abs(v) + (v > 0 ? ' ms earlier' : ' ms later') };
['lives', 'win', 'vol', 'sync'].forEach(k => {
  const el = $('s_' + k), paint = () => { if (show[k]) el.nextElementSibling.textContent = show[k](el.value); };
  el.value = set[k]; paint();
  el.addEventListener('input', () => { set[k] = +el.value; paint(); keep(); if (k === 'vol') Sound.vol(); if (k === 'sync') resync(); });
});

/* ---------- sound: every built-in note is made here, there are no audio files ---------- */
const Sound = (() => {
  let src = null, duck = null, ctx, out, bend, noise, timer, queue = [], qi = 0, t0 = 0, bus = null, live = [];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function on() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain(); const comp = ctx.createDynamicsCompressor(); out.connect(comp).connect(ctx.destination); vol();
      noise = ctx.createBuffer(1, ctx.sampleRate * .3, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }
  function vol() { if (out) out.gain.setTargetAtTime(set.vol * .9, ctx.currentTime, .02); }
  function tone(to, type, f, t, dur, g, det) {
    const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.value = f; if (det) det.connect(o.detune);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0004, t + dur);
    o.connect(a).connect(to); o.start(t); o.stop(t + dur + .02);
  }
  const bell = (to, m, t, d, g, det) => { const f = hz(m); tone(to, 'triangle', f, t, Math.max(.5, d * 1.5), g, det); tone(to, 'sine', f * 2, t, .45, g * .4, det); tone(to, 'sine', f * 4.02, t, .16, g * .22, det); };
  function shaker(to, t, g) { const s = ctx.createBufferSource(), h = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; h.type = 'highpass'; h.frequency.value = 7500; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0004, t + .07); s.connect(h).connect(a).connect(to); s.start(t); s.stop(t + .09); }
  const VOICE = {
    soft: (m, t, d) => bell(bus, m, t, d, .15, bend),
    low: (m, t, d) => { tone(bus, 'sawtooth', hz(m - 12), t, Math.max(.35, d * 1.2), .07, bend); tone(bus, 'triangle', hz(m - 12), t, Math.max(.4, d * 1.3), .2, bend); bell(bus, m, t, d, .1, bend); },
    full: (m, t, d) => { bell(bus, m, t, d, .22, bend); tone(bus, 'triangle', hz(m - 12), t, Math.max(.4, d * 1.3), .12, bend); tone(bus, 'sine', hz(m + 12), t, .4, .06, bend); }
  };
  function plan(s) {
    if (s.audio) return [];
    const q = [], fast = s.beat < .28;
    s.melody.forEach(n => q.push([n.t, t => n.voice ? VOICE[n.voice](n.m, t, n.d) : bell(bus, n.m, t, n.d, .24, bend)]));
    s.chords.forEach(c => {
      const v = c.soft ? .55 : 1, half = b => s.bar === 4 && b >= 2 ? c.half : c.notes;
      q.push([c.t, t => tone(bus, 'triangle', hz(c.notes[0] - 12), t, Math.max(.22, s.beat * 1.7), .34 * v, bend)]);
      if (s.bar === 4) q.push([c.t + 2 * s.beat, t => tone(bus, 'triangle', hz((c.half === c.notes ? c.notes[2] : c.half[0]) - 12), t, Math.max(.22, s.beat * 1.5), .28 * v, bend)]);
      for (let b = 1; b < s.bar; b += s.bar === 4 ? 2 : 1) half(b).forEach(m => q.push([c.t + b * s.beat, t => tone(bus, 'sine', hz(m + 12), t, .3, .055, bend)]));
    });
    for (let b = 0; b < s.bars * s.bar; b++) { q.push([b * s.beat, t => shaker(bus, t, b % s.bar ? .07 : .13)]); if (!fast) q.push([(b + .5) * s.beat, t => shaker(bus, t, .035)]); }
    const step = Math.max(1, Math.round(.45 / s.beat)); // the count-in stays countable at any speed
    for (let b = 0; b < s.intro * s.bar; b += step) q.push([b * s.beat, t => tone(bus, 'sine', b % s.bar ? 880 : 1320, t, .09, .16, null)]);
    [0, 4, 7, 12].forEach((x, i) => q.push([s.end + i * .07, t => bell(bus, 72 + x + (s.key || 0), t, 1.4, .2, bend)]));
    return q.sort((a, b) => a[0] - b[0]);
  }
  function pump() { while (qi < queue.length && t0 + queue[qi][0] < ctx.currentTime + 1.6) { const [t, f] = queue[qi++]; if (t0 + t > ctx.currentTime - .05) f(Math.max(ctx.currentTime, t0 + t)); } }
  function kill() { clearInterval(timer); if (src) { const r = src; src = null; setTimeout(() => { try { r.stop(); } catch (e) {} }, 300); } if (bus) { const b = bus, d = bend; b.gain.cancelScheduledValues(0); b.gain.setTargetAtTime(0, ctx.currentTime, .03); setTimeout(() => { b.disconnect(); try { d.stop(); } catch (e) {} }, 300); bus = null; } }
  return {
    on, vol, unlock() { on(); if (ctx.state === 'suspended' && !paused) ctx.resume(); },
    async play(s, q, from) { on(); await ctx.resume(); kill(); bus = ctx.createGain(); bus.connect(out); bend = ctx.createConstantSource(); bend.offset.value = 0; bend.start(); queue = q || plan(s); qi = 0; t0 = ctx.currentTime + .25 - (from || 0); pump(); timer = setInterval(pump, 200);
      src = null; if (s && s.audio) { src = ctx.createBufferSource(); src.buffer = s.audio; src.playbackRate.value = s.rate; duck = ctx.createGain(); const f = ctx.createGain(); src.connect(duck).connect(f).connect(bus); src.start(t0 + s.lead); f.gain.setValueAtTime(.8, t0 + s.lead); if (isFinite(s.end)) { f.gain.setValueAtTime(.8, t0 + Math.max(s.lead, s.end - 1.8)); f.gain.linearRampToValueAtTime(0, t0 + s.end + .4); } bend.connect(src.detune); } },
    decode(buf) { return on().decodeAudioData(buf); },
    time() { return ctx ? ctx.currentTime - t0 - (ctx.outputLatency || ctx.baseLatency || 0) : 0; },
    suspend() { return ctx.suspend(); }, resume() { return ctx.resume(); },
    /* a mistake: the whole band goes out of tune for a moment */
    sour() { if (!bus) return;
      if (src) { const t = ctx.currentTime, v = duck.gain; v.cancelScheduledValues(t); v.setValueAtTime(v.value, t); v.linearRampToValueAtTime(.2, t + .05); v.setValueAtTime(.2, t + .35); v.linearRampToValueAtTime(1, t + .6); tone(bus, 'sawtooth', 117, t, .4, .22, null); tone(bus, 'sawtooth', 124, t, .4, .22, null); return; } // a recording must not drift, so it ducks instead
      const p = bend.offset, t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(-190, t + .09); p.linearRampToValueAtTime(-150, t + .4); p.linearRampToValueAtTime(0, t + .7); },
    /* the last life: the record stops */
    die() { if (!bus) return; const t = ctx.currentTime; clearInterval(timer); bend.offset.cancelScheduledValues(t); bend.offset.setValueAtTime(bend.offset.value, t); bend.offset.linearRampToValueAtTime(-3600, t + 1.5); bus.gain.setValueAtTime(1, t); bus.gain.linearRampToValueAtTime(0, t + 1.6); setTimeout(kill, 1700); },
    /* a light comes back */
    gift() { if (!ctx) return; [79, 84, 88, 91].forEach((m, i) => bell(out, m, ctx.currentTime + i * .07, .4, .16, null)); },
    kill, pluck(i) { if (!ctx || ctx.state !== 'running') return; bell(out, [60, 62, 64, 67, 69, 72, 74, 76][i % 8], ctx.currentTime, .5, .16, null); },
    /* the sync test: a click exactly on every beat, for half an hour if needed */
    clicks(period) { return this.play(null, Array.from({ length: 1200 }, (_, i) => [(i + 1) * period, t => { tone(bus, 'square', 1150, t, .05, .16, null); tone(bus, 'sine', 1150, t, .14, .4, null); }])); }
  };
})();

/* ---------- state ---------- */
let net, room = '', phase = 'lobby', players = {}, bots = {}, teams = [], cur = null, paused = false, plucks = 0;
let song = null, notes = [], lives = 5, ready = new Set(), resumeAt = 0, lostWho = [], offs = {}, dead = false, finishing = false, skip = new Set(), streak = 0, noteT = 0;
const everyone = () => Object.assign({}, players, bots);
const nameOf = p => (everyone()[p] || { n: '?' }).n;
const online = p => { const x = everyone()[p]; return !!x && x.on; };

function publish(extra) {
  const s = { phase, teams: teams.map(t => ({ m: t.m, score: t.score == null ? null : t.score, miss: t.miss, speed: t.speed })), at: Math.round(net.now()) };
  if (cur) s.cur = cur; if (phase === 'sync') s.sync = sync;
  Object.assign(s, extra || {});
  return L.set(net.ref(`rooms/${room}/state`), JSON.stringify(s)).then(() => warn(''), e => warn(/permission/i.test(e.message) ? 'The database refused the game. Publish the rules in Firebase: Realtime Database, Rules tab.' : 'Could not save to the database: ' + e.message));
}
function warn(t) { $('warn').textContent = t; $('warn').classList.toggle('on', !!t); }
function go(p) { phase = p; ['lobby', 'board', 'sync', 'rec', 'play', 'result'].forEach(v => $(v).classList.toggle('on', v === (p === 'ready' || p === 'pause' ? 'play' : p))); paint(); }

function qrs() {
  const base = location.href.split(/[?#]/)[0].replace(/[^/]*$/, ''), link = `${base}?r=${room}`;
  const q = L.qrcode(0, 'M'); q.addData(link); q.make();
  ['qr1', 'qr2'].forEach(i => { $(i).innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); });
  $('url').textContent = base.replace(/^https?:\/\//, '').replace(/\/$/, ''); $('code1').textContent = $('code2').textContent = room;
  if (location.protocol === 'file:') warn('Open this page from your GitHub Pages address. Phones cannot reach a file on this computer.');
}

try { net = G.connect(); } catch (e) { $('lobby').classList.add('on'); warn('The game cannot find its database. Check config.js.'); return; }
let everOn = false;
net.watch.push(on => { if (on) { if (everOn && room) net.tune(room, 'host', 4); everOn = true; warn(''); } else if (everOn) warn('This computer lost its connection. Reconnecting…'); });
setTimeout(() => { if (!everOn) warn('Cannot reach the database. This network may block it: try a phone hotspot.'); }, 9000);

async function open(fresh) {
  let old = fresh ? '' : G.store.get('wit_room') || '';
  if (/^[A-Z]{4}$/.test(old)) {
    try { const s = await Promise.race([L.get(net.ref(`rooms/${old}`)), new Promise((_, x) => setTimeout(x, 8000))]); const v = s.val(), st = v && v.state && JSON.parse(v.state);
      if (st && Math.abs(net.now() - st.at) < 12 * 3600e3) { room = old; players = v.players || {}; teams = (st.teams || []).map(t => ({ m: t.m.filter(p => players[p]), score: t.score, miss: t.miss, speed: t.speed })).filter(t => t.m.length); }
    } catch (e) {}
  }
  if (!room) { const a = 'ABCDEFGHJKLMNPRSTUVWXYZ'; room = [...crypto.getRandomValues(new Uint8Array(4))].map(x => a[x % a.length]).join(''); G.store.set('wit_room', room); await Promise.race([L.set(net.ref(`rooms/${room}`), null).catch(() => {}), new Promise(r => setTimeout(r, 4000))]); }
  qrs(); cur = null; go(teams.length ? 'board' : 'lobby'); publish(); net.tune(room, 'host', 6);
  L.onValue(net.ref(`rooms/${room}/players`), s => {
    const v = Object.fromEntries(Object.entries(s.val() || {}).filter(x => x[1] && x[1].n)), fresh = Object.keys(v).filter(p => !players[p]); players = v;
    fresh.forEach(() => { Sound.pluck(plucks++); pluckTitle(); });
    if (phase === 'board' || (phase !== 'lobby' && teams.length)) place();
    checkLine(); paint();
  });
  L.onChildAdded(net.ref(`rooms/${room}/taps`), s => onTap(s.val()));
}

/* ---------- teams ---------- */
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makeTeams() {
  const all = shuffle(Object.keys(everyone()).filter(online)), k = Math.ceil(all.length / MAXTEAM) || 1;
  teams = Array.from({ length: k }, () => ({ m: [], score: null })); all.forEach((p, i) => teams[i % k].m.push(p));
}
function place() { // late arrivals join the smallest team that still has room, people taken off the list leave
  const e = everyone(); let ch = false;
  teams.forEach(t => { const n = t.m.length; t.m = t.m.filter(p => e[p]); if (t.m.length !== n) ch = true; });
  Object.keys(e).forEach(p => {
    if (!e[p].on || teams.some(t => t.m.includes(p))) return;
    const busy = cur && cur.team, opts = teams.filter((t, i) => t.m.length < MAXTEAM && !(phase !== 'board' && i === busy)).sort((a, b) => (a.score != null) - (b.score != null) || a.m.length - b.m.length);
    if (opts[0]) opts[0].m.push(p);
    else { // every team is full: open a new one and move people over from teams that have not played, so nobody plays alone
      const t = { m: [p], score: null }; teams.push(t);
      for (;;) { const big = teams.filter((x, i) => x !== t && x.score == null && !(phase !== 'board' && i === busy)).sort((a, b) => b.m.length - a.m.length)[0]; if (!big || big.m.length <= t.m.length + 1) break; t.m.push(big.m.pop()); }
    }
    ch = true;
  });
  if (phase === 'board') teams = teams.filter(t => t.m.length);
  if (ch && phase === 'board') publish();
}

/* ---------- a round ---------- */
function prepare(team) {
  Sound.on(); const m = (team === 'all' ? shuffle(teams.flatMap(t => t.m)) : teams[team].m).filter(online);
  if (!m.length) { warn('Nobody in this team is connected.'); setTimeout(() => warn(''), 3000); return; }
  const k = Math.min(MAXTEAM, m.length), assign = {}; m.forEach((p, i) => assign[p] = i % k);
  const round = Math.floor(net.now());
  cur = { round, team, assign, colors: k };
  L.set(net.ref(`rooms/${room}/taps`), null).catch(() => {});
  ready = new Set(Object.keys(bots)); skip = new Set(); lives = set.lives; notes = []; dead = finishing = paused = false; offs = {}; streak = 0; song = null;
  view.reset(k); $('cue').textContent = ''; $('sheet').classList.remove('on'); go('ready'); publish(); net.tune(room, 'host', 4);
}
/* song and speed can be picked in Settings and on the check-in screen */
function chosen() {
  songLists.forEach(l => { l.value = set.song; }); document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-checked', +b.dataset.v === set.speed));
}
songLists.forEach(l => { l.onchange = () => { const v = l.value; if (v === 'own' && !Own.ready()) { chosen(); if (!$('dlg').open) $('dlg').showModal(); $('ownfile').focus(); return; } set.song = v; keep(); chosen(); if (want) hear(true); }; });
/* Settings: hear the chosen song at the chosen speed, without a game */
let want = false, hearing = 0, hearId = 0;
async function hear(on) {
  const id = ++hearId; want = on; clearTimeout(hearing); if (hearing) Sound.kill(); hearing = 0; $('hear').textContent = on ? 'Stop' : 'Listen'; if (!on) return;
  try {
    const s = set.song === 'own' && Own.ready() ? await Own.song(set.speed) : G.buildSong(G.SONGS[set.song] ? set.song : DEF.song, set.speed), from = s.audio ? s.lead : s.melody[0].t; // skip the count-in
    if (id !== hearId) return;
    await Sound.play(s, null, from);
    if (id !== hearId) { if (!want) Sound.kill(); return; } // stopped while it was still starting
    hearing = setTimeout(() => hear(false), (s.end - from + 2.5) * 1000);
  } catch (e) { if (id === hearId) hear(false); }
}
$('hear').onclick = () => hear(!want); $('dlg').addEventListener('close', () => hear(false));
async function start() {
  if (phase !== 'ready') return; if (set.song === 'own' && !Own.ready()) set.song = 'jingle';
  phase = 'starting'; paint();
  const rule = G.pace(set.speed, set.win); cur.win = rule.win; cur.early = rule.early; view.travel = rule.travel;
  try { song = set.song === 'own' ? await Own.song(set.speed) : G.buildSong(set.song, set.speed); } catch (e) { phase = 'ready'; paint(); warn('The audio file could not be opened. Choose it again in Settings.'); return; }
  const chart = G.makeChart(song, cur.colors, cur.round % 1e9, rule.gap);
  notes = chart.map(([t, c], i) => ({ i, t, c, s: 'due', hit: new Set() }));
  await Sound.play(song);
  cur.chart = chart; cur.startAt = Math.round(net.now() - judgeTime() * 1000); go('play'); publish(); settle(cur.round);
  Object.keys(bots).forEach(p => { if (p in cur.assign) bots[p].next = 0; });
}
/* The sound card tells its true delay only once music is playing, so the start time is checked again before the first square. */
function settle(round) {
  setTimeout(() => {
    const o = phase === 'sync' ? sync : phase === 'play' ? cur : null; if (!o || o.round !== round) return;
    const t = Math.round(net.now() - judgeTime() * 1000); if (Math.abs(t - o.startAt) > 12) { o.startAt = t; publish(); }
  }, 1300);
}
/* thirty good squares in a row give one light back, which keeps the long songs alive */
const ROW = 30;
function good(n) { n.s = 'hit'; n.at = performance.now(); n.who = who(n.c); view.pluck(n.c); if (++streak >= ROW) { streak = 0; if (lives < set.lives) { lives++; view.gift = performance.now(); Sound.gift(); noteT = performance.now() + 2600; paint(); setTimeout(paint, 2700); } } }
/* mistakes of one person: squares of their color that were decided without their tap */
function mistakes() { const r = {}; Object.keys(cur.assign).forEach(p => r[p] = 0); notes.forEach(n => { if (n.s === 'hit' || n.s === 'miss') (n.who || []).forEach(p => { if (!n.hit.has(p) || n.s === 'miss' && n.early) r[p]++; }); }); return r; }
const who = c => Object.keys(cur.assign).filter(p => cur.assign[p] === c && !skip.has(p));
const need = c => Math.max(1, Math.ceil(who(c).length / 2));
function onTap(v) {
  if (phase === 'sync') { if (v && v.k === 's' && sync && v.r === sync.round) heard(v.p, v.d); return; }
  if (!cur || !v || v.r !== cur.round || !(v.p in cur.assign)) return;
  if (v.k === 'r') { if (phase === 'ready') { ready.add(v.p); view.pluck(cur.assign[v.p]); Sound.pluck(cur.assign[v.p]); paint(); } return; }
  if (phase !== 'play' && phase !== 'pause' || dead) return;
  const n = notes[v.n]; if (!n || n.c !== cur.assign[v.p]) return;
  if (v.k === 'e') { if (cur.team !== 'all' && n.s === 'due') miss(n); return; }
  if (v.k !== 'h' || n.hit.has(v.p)) return;
  n.hit.add(v.p); (offs[v.p] = offs[v.p] || []).push(Math.abs(v.d));
  if (n.hit.size < need(n.c)) return;
  if (n.s === 'due') good(n);
  else if (n.s === 'miss' && !n.early) { lives++; good(n); } // the signal was late, not the player
}
function miss(n) {
  n.early = judgeTime() < n.t + cur.win; n.s = 'miss'; n.at = performance.now(); n.who = who(n.c); streak = 0; lives--; view.slack(n.c); Sound.sour();
  if (lives <= 0) { dead = true; Sound.die(); setTimeout(() => finish(false), 1900); }
}
const judgeTime = () => Sound.time() + Math.min(0, set.sync) / 1000;
const ctxTime = () => ({ t: Date.now(), j: judgeTime() });
const drawTime = () => Sound.time() + set.sync / 1000;
function tick() {
  if (phase !== 'play' || dead || finishing) return;
  const t = judgeTime(), wait = cur.win + (lives > 1 ? .7 : 1.4);
  for (const n of notes) { if (n.t > t + 1) break;
    if (n.s === 'due') Object.keys(bots).forEach(p => { if (cur.assign[p] === n.c && t >= n.t + (n.i % 5 - 2) * .04 && !(n.bot && n.bot.has(p))) { (n.bot = n.bot || new Set()).add(p); if (Math.random() < .96) onTap({ p, r: cur.round, k: 'h', n: n.i, d: (n.i % 5 - 2) * 40 }); } });
    if (n.s === 'due' && t > n.t + wait) { miss(n); if (dead) return; } }
  if (t > song.end + 1.2 && !notes.some(n => n.s === 'due')) { finishing = true; finish(true); }
}
function finish(win, stopped) {
  Sound.kill(); if (!cur) return; if (paused) { paused = false; Sound.resume(); }
  const hits = notes.filter(n => n.s === 'hit').length, score = notes.length ? Math.round(100 * hits / notes.length) : 0;
  if (cur.team !== 'all' && teams[cur.team] && !stopped) { const t = teams[cur.team]; if (t.score == null || score >= t.score) { t.score = score; t.miss = mistakes(); t.speed = set.speed; } } // the better run counts
  if (stopped) { cur = null; go('board'); publish(); return; }
  const best = Object.keys(offs).filter(p => offs[p].length >= 3 && !bots[p]).map(p => [p, offs[p].reduce((a, b) => a + b, 0) / offs[p].length]).sort((a, b) => a[1] - b[1])[0];
  const miss = mistakes(), e = everyone(), row = Object.keys(miss).filter(p => e[p] && !skip.has(p)).sort((a, b) => miss[a] - miss[b] || nameOf(a).localeCompare(nameOf(b))), total = row.reduce((x, p) => x + miss[p], 0);
  $('rh').textContent = win ? 'In tune' : 'Out of tune';
  $('rn').textContent = `${score}% of the squares on time, ${total ? G.count(total, 'mistake', 'mistakes') : 'no mistakes'}`;
  $('rp').textContent = (win ? `Finished ${song.title} at ${pct(set.speed)} speed with ${lives} of ${set.lives} lights left.` : `The garland went dark during ${song.title} at ${pct(set.speed)} speed.`) + (best ? ` Most precise: ${nameOf(best[0])}, ${Math.round(best[1])} ms from the beat on average.` : '');
  $('rl').className = row.length > 8 ? 'many' : '';
  $('rl').replaceChildren(...row.map(p => { const c = cur.assign[p], d = document.createElement('div'); d.className = 'who' + (miss[p] ? '' : ' clean'); const i = document.createElement('i'); i.className = 'chip'; i.style.background = C[c].hex; i.innerHTML = G.svg(c); const x = document.createElement('div'), n = document.createElement('b'), k = document.createElement('span'); n.textContent = nameOf(p); k.textContent = miss[p] ? G.count(miss[p], 'mistake', 'mistakes') : 'No mistakes'; x.append(n, k); d.append(i, x); return d; }));
  view.finale(win); delete cur.chart; go('result'); publish({ win, score, miss });
}

/* ---------- sync test: every phone taps along and sees how early or late it is ---------- */
const PERIOD = 1.5; let sync = null, taps = {}, before = 'lobby', reT = 0;
async function startSync() {
  if (phase !== 'lobby' && phase !== 'board') return; before = phase; taps = {}; cur = null; phase = 'starting'; view.reset(1);
  L.set(net.ref(`rooms/${room}/taps`), null).catch(() => {});
  await Sound.clicks(PERIOD); sync = { round: Math.floor(net.now()), period: PERIOD, startAt: Math.round(net.now() - judgeTime() * 1000) };
  go('sync'); publish(); settle(sync.round); net.tune(room, 'host', 4);
}
function resync() { if (phase !== 'sync') return; clearTimeout(reT); reT = setTimeout(() => { if (phase !== 'sync') return; sync.startAt = Math.round(net.now() - judgeTime() * 1000); taps = {}; publish(); paint(); }, 250); }
function endSync() { if (phase !== 'sync') return; Sound.kill(); sync = null; go(before); if (before === 'board') { place(); paint(); } publish(); }
function heard(p, d) { if (!everyone()[p]) return; (taps[p] = taps[p] || []).push(d); taps[p] = taps[p].slice(-6); view.lanes[0] && view.pluck(0); if (phase === 'sync') paintSync(); }
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
function paintSync() {
  const e = everyone(), ids = Object.keys(e).filter(p => online(p) && !bots[p]).sort((a, b) => (e[a].j || 0) - (e[b].j || 0)), all = ids.filter(p => (taps[p] || []).length >= 3).map(p => mean(taps[p]));
  const m = all.length ? Math.round(mean(all) / 10) * 10 : 0;
  $('syp').textContent = !ids.length ? 'Nobody has joined yet. Go back and let people scan the code first.' : !all.length ? 'Everyone: tap your phone when the square fills the box, exactly on the click.' :
m > 100 ? `On average you are ${m} ms late. Move the squares about ${Math.min(400, Math.round(m / 20) * 20)} ms earlier.` : m < -100 ? `On average you are ${-m} ms early. Wait until the square fills the box.` : `On average: ${G.ms(m).toLowerCase()}. That is good, there is nothing to change.`;
  $('syh').textContent = `Left is early, right is late, the ends are 400 ms away. At ${pct(set.speed)} speed the game accepts up to ${Math.round(G.pace(set.speed, set.win).win * 1000)} ms.`;
  $('syl').replaceChildren(...ids.map(p => {
    const t = taps[p] || [], d = document.createElement('div'); d.className = 'sy' + (t.length ? '' : ' no');
    const n = document.createElement('b'); n.textContent = e[p].n; const s = document.createElement('span'); s.className = 's';
    t.forEach((x, i) => { const k = document.createElement('i'); k.style.left = 50 + Math.max(-400, Math.min(400, x)) / 8 + '%'; k.style.opacity = .2 + .8 * (i + 1) / t.length; s.append(k); });
    const v = document.createElement('span'); v.className = 'v'; v.textContent = t.length ? G.ms(mean(t)) : 'No taps yet'; d.append(n, s, v); return d;
  }));
}

/* ---------- your own song: the file stays on this computer, only the times of the squares are used ---------- */
const Own = (() => {
  let rec = null, buf = null, marks = [], on = false, back = 'lobby', auto = 0; const paint = () => painter();
  const idb = (mode, f) => new Promise((ok, no) => { const o = indexedDB.open('wit', 1); o.onupgradeneeded = () => o.result.createObjectStore('own'); o.onerror = () => no(o.error); o.onsuccess = () => { const q = f(o.result.transaction('own', mode).objectStore('own')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }; });
  const save = () => idb('readwrite', s => s.put(rec, 'song')).catch(() => {});
  try { idb('readonly', s => s.get('song')).then(r => { if (r && r.blob) { rec = r; paint(); } }, () => {}); } catch (e) {}
  const audio = async () => buf || (buf = await Sound.decode(await rec.blob.arrayBuffer()));
  const tapped = () => !!(rec && rec.map && rec.map.length > 3);
  function painter() {
    $('owntext').textContent = !rec ? 'Play any recording you have on this computer. The file stays here and is not uploaded.' : !tapped() ? `${rec.name}: now tap the squares once.` : `${rec.name}: ready, ${rec.map.length} squares.`;
    $('ownfile').textContent = rec ? 'Choose another file' : 'Choose an audio file'; $('ownrec').style.display = rec ? '' : 'none'; $('ownrec').textContent = tapped() ? 'Tap the squares again' : 'Tap the squares';
    songLists.forEach(l => { l.querySelector('option[value=own]').textContent = tapped() ? rec.name : 'Your own song (add it first)'; });
    if (phase === 'rec') {
      $('recp').textContent = on ? 'Press Space each time a square should reach the box. Every beat or every second beat works well.' : 'The song will play once. Press Space on the beat, and each press becomes a square.';
      $('recn').textContent = on ? G.count(marks.length, 'square', 'squares') : ''; $('recgo').textContent = on ? 'Tap here or press Space' : 'Play the song'; $('recend').style.display = on ? '' : 'none';
    }
  }
  async function open() { if (!rec) return; $('dlg').close(); back = phase; Sound.on(); view.reset(1); on = false; marks = []; go('rec'); try { await audio(); } catch (e) { leave(); warn('This file could not be opened as music. Try an MP3.'); setTimeout(() => warn(''), 6000); } }
  async function run() { const a = await audio(); marks = []; await Sound.play({ audio: a, rate: 1, lead: 1, end: Infinity }); on = true; clearTimeout(auto); auto = setTimeout(stop, (a.duration + 1) * 1000); painter(); }
  function hit() { const t = Sound.time(); if (t < 1 || marks.length && t - marks[marks.length - 1] < .15) return; marks.push(t); view.pluck(0); painter(); }
  function stop() { if (!on) return; if (marks.length < 4) { warn('Tap at least 4 squares before you finish.'); setTimeout(() => warn(''), 3500); if (Sound.time() < buf.duration) return; leave(); return; } rec.map = marks.map(t => Math.round((t - 1) * 1000) / 1000); save(); set.song = 'own'; keep(); leave(); }
  function leave() { clearTimeout(auto); on = false; Sound.kill(); if (phase === 'rec') { if (back === 'ready' && cur) view.reset(cur.colors); go(back); } painter(); }
  $('ownfile').onclick = () => $('ownpick').click(); $('ownrec').onclick = open;
  $('ownpick').onchange = async () => { const f = $('ownpick').files[0]; $('ownpick').value = ''; if (!f) return; const old = [rec, buf]; rec = { name: f.name.replace(/\.[^.]+$/, '').slice(0, 40), blob: f, map: null }; buf = null; $('owntext').textContent = 'Opening the file…'; try { await audio(); save(); painter(); } catch (e) { [rec, buf] = old; painter(); $('owntext').textContent = 'This file could not be opened as music. Try an MP3.'; } };
  $('recgo').onpointerdown = e => { if (on) { e.preventDefault(); hit(); } }; $('recgo').onclick = () => { if (!on) run(); }; $('recend').onclick = stop; $('recno').onclick = leave;
  return {
    ready: tapped, paint: painter, recording: () => on, marks: () => marks, space() { if (on) hit(); else run(); },
    async song(speed) { const a = await audio(), f = rec.map[0] / speed, lead = Math.max(.3, G.LEAD - f), last = rec.map[rec.map.length - 1] / speed; return { id: 'own', title: rec.name, audio: a, rate: speed, lead, beat: .6, bar: 4, bars: 0, intro: 0, melody: [], chords: [], spots: rec.map.map(t => lead + t / speed), end: lead + last + 2.5 }; }
  };
})();

/* ---------- pause ---------- */
function halt(reason) { if (phase !== 'play' || dead || finishing) return; paused = true; Sound.suspend(); lostWho = reason || []; cur.from = judgeTime(); go('pause'); publish(); }
function checkLine() {
  if (!cur || !cur.assign) return; const gone = Object.keys(cur.assign).filter(p => !online(p) && !skip.has(p));
  if (phase === 'play' && gone.length) { if (cur.team === 'all') { gone.forEach(p => skip.add(p)); } else halt(gone); }
  else if (phase === 'pause' && lostWho.length && !resumeAt) { lostWho = gone; if (!gone.length) resume(); }
}
function resume() {
  if (phase !== 'pause' || resumeAt) return;
  lostWho.forEach(p => skip.add(p)); lostWho = [];
  const from = cur.from; notes.forEach(n => { if (n.s === 'due' && (n.t < from || !who(n.c).length)) n.s = 'void'; });
  resumeAt = performance.now() + 3000; paint();
  setTimeout(async () => { resumeAt = 0; if (phase !== 'pause') return; await Sound.resume(); paused = false; cur.startAt = Math.round(net.now() - judgeTime() * 1000); go('play'); publish(); checkLine(); }, 3000);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) halt([]); });

/* ---------- drawing ---------- */
const cv = $('c'), g = cv.getContext('2d'), icons = C.map(c => new Path2D(c.icon));
let W = 0, H = 0, R = 16; // R = one rem
function size() { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); R = parseFloat(getComputedStyle(document.documentElement).fontSize); }
addEventListener('resize', size); size(); document.fonts && document.fonts.ready.then(size);

const title = { a: 0, t: 0 }; function pluckTitle() { title.a = 1; title.t = performance.now(); }
const view = {
  k: 0, lanes: [], fin: null, travel: TRAVEL, gift: -9e9,
  reset(k) { this.k = k; this.lanes = Array.from({ length: k }, () => ({ hit: -9e9, slack: -9e9 })); this.bulbs = []; },
  pluck(c) { if (this.lanes[c]) this.lanes[c].hit = performance.now(); }, slack(c) { if (this.lanes[c]) this.lanes[c].slack = performance.now(); },
  finale(win) { this.fin = { win, t: performance.now() }; }
};
/* one string: it swings when plucked and sags when a square is missed */
function string(x0, x1, y, col, hitAge, slackAge, w, big) {
  const amp = hitAge < 900 && !calm ? (big || .55 * R) * Math.exp(-hitAge / 240) * Math.cos(hitAge / 17) : 0;
  const sag = slackAge < 1100 ? 1.5 * R * Math.sin(Math.min(1, slackAge / 150) * Math.PI / 2) * Math.max(0, 1 - Math.max(0, slackAge - 150) / 950) : 0;
  g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + amp * 2 + sag * 2, x1, y); g.stroke();
}
function tile(c, x, y, s, o) {
  o = o || {}; g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot); if (o.a != null) g.globalAlpha = o.a;
  g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s, s * .13);
  if (o.ghost) { g.fillStyle = SNOW; g.fill(); g.strokeStyle = INK; g.lineWidth = .18 * R; g.stroke(); g.fillStyle = C[c].hex; g.globalAlpha = (o.a == null ? 1 : o.a) * .9; }
  else { g.fillStyle = C[c].hex; g.fill(); g.strokeStyle = INK; g.lineWidth = .18 * R; g.stroke(); g.fillStyle = C[c].ink; }
  if (o.ghost && c === 2) g.fillStyle = '#C98F00';
  const q = s * .62 / 24; g.scale(q, q); g.translate(-12, -12); g.fill(icons[c]); g.restore();
}
function garland(now) { // the lives
  const n = set.lives, x0 = W * .36, x1 = W - 4 * R, y0 = 1.6 * R, dip = 2.9 * R;
  g.strokeStyle = INK; g.lineWidth = .16 * R; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 + dip * 2, x1, y0); g.stroke();
  for (let i = 0; i < n; i++) {
    const u = (i + 1) / (n + 1), x = x0 + (x1 - x0) * u, y = y0 + 4 * dip * u * (1 - u), on = i < lives, up = on && i === lives - 1 && now - view.gift < 700 ? Math.sin((now - view.gift) / 700 * Math.PI) * .45 : 0;
    g.fillStyle = INK; g.fillRect(x - .35 * R, y - .1 * R, .7 * R, .75 * R);
    g.beginPath(); g.ellipse(x, y + 1.6 * R, (.95 + up) * R, (1.2 + up) * R, 0, 0, 7); g.fillStyle = on ? '#FFC21A' : '#B9CBD8'; g.fill(); g.lineWidth = .16 * R; g.stroke();
    if (on) { g.beginPath(); g.ellipse(x - .3 * R, y + 1.2 * R, .18 * R, .36 * R, .4, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  }
}
function fit(t, max) { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
function drawPlay(now) {
  const k = view.k, top = 8.2 * R, bot = H - 6 * R, lh = (bot - top) / k, s = Math.min(lh * .7, 5.6 * R), lx = 23 * R + s / 2, x1 = W + 10;
  const t = phase === 'play' || phase === 'pause' ? drawTime() : -99, v = (W - lx + s) / view.travel;
  if (phase === 'play' || phase === 'pause') { g.fillStyle = FROST; g.fillRect(0, H - .5 * R, W, .5 * R); g.fillStyle = INK; g.fillRect(0, H - .5 * R, W * Math.max(0, Math.min(1, t / song.end)), .5 * R); }
  for (let c = 0; c < k; c++) {
    const y = top + lh * (c + .5), l = view.lanes[c], ha = now - l.hit, sa = now - l.slack;
    string(lx + s / 2, x1, y, ha < 700 ? C[c].hex : sa < 900 ? FROST : INK, ha, sa, ha < 700 ? .42 * R : .17 * R);
    const m = Object.keys(cur.assign).filter(p => cur.assign[p] === c), wait = phase === 'ready' && !m.every(p => ready.has(p) || !online(p));
    g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = INK;
    const group = m.length > 1, fs = group ? Math.min(1.5 * R, lh * (m.length > 2 ? .37 : .44)) : Math.min(2.1 * R, lh * .5); g.font = `700 ${fs}px Onest, sans-serif`;
    const lines = []; if (group) for (let i = 0; i < m.length; i += 2) lines.push(m.slice(i, i + 2)); else lines.push(m);
    lines.forEach((ln, i) => { g.globalAlpha = ln.every(p => skip.has(p) || !online(p)) || wait ? .5 : 1; g.fillText(fit(ln.map(nameOf).join(', '), 18.5 * R), 22 * R, y + (i - (lines.length - 1) / 2) * fs * 1.2); }); g.globalAlpha = 1;
    tile(c, lx, y, s, { ghost: !(phase === 'ready' && !wait) });
  }
  if (phase !== 'play' && phase !== 'pause') return;
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i], y = top + lh * (n.c + .5), x = lx + (n.t - t) * v;
    if (n.t - t > view.travel + 1 || n.s === 'void') continue;
    if (n.s === 'due') { const late = t - n.t; tile(n.c, Math.max(lx, x), y, late > 0 ? s * Math.max(.5, 1 - Math.max(0, late - cur.win) * .7) : s); }
    else if (n.s === 'hit') { const a = (now - n.at) / 320; if (a < 1) tile(n.c, lx, y, s * (1 + a * .55), { a: 1 - a }); }
    else { const a = (now - n.at) / 800; if (a < 1) tile(n.c, Math.max(lx, n.early ? x : lx), y + a * a * 7 * R, s * (.9 - a * .3), { rot: calm ? 0 : a * 1.3, a: 1 - a }); }
  }
}
const flakes = Array.from({ length: 46 }, () => [Math.random(), Math.random(), .12 + Math.random() * .22, .5 + Math.random()]);
function snow(now) { if (calm) return; g.fillStyle = '#fff'; for (const [x, y, r, v] of flakes) { g.beginPath(); g.arc((x + Math.sin(now / 3000 * v + y * 9) * .012) * W, ((y + now / 42000 * v) % 1) * (H + 2 * R) - R, r * R, 0, 7); g.fill(); } }
function drawRec(now) { // squares already tapped drift away to the left
  const y = 20 * R, x0 = W * .72, t = Sound.time(); string(-10, W + 10, y, INK, now - view.lanes[0].hit, 9e9, .2 * R); tile(0, x0, y, 5.2 * R, { ghost: true });
  if (Own.recording()) Own.marks().forEach(m => { const x = x0 - (t - m) * 9 * R; if (x > -4 * R) tile(0, x, y, 4 * R); });
}
function drawSync(now) {
  const y = 15.6 * R, s = 5.2 * R, lx = 14 * R, t = drawTime(), v = (W - lx + s) / TRAVEL, ha = now - view.lanes[0].hit;
  string(lx, W + 10, y, INK, ha, 9e9, .2 * R); tile(7, lx, y, s, { ghost: true });
  for (let n = Math.max(1, Math.ceil(t / PERIOD - .25)); n * PERIOD - t < TRAVEL + 1; n++) { const d = n * PERIOD - t; tile(7, Math.max(lx, lx + d * v), y, s, { a: d < 0 ? Math.max(0, 1 + d / .3) : 1 }); }
}
function frame() {
  requestAnimationFrame(frame); tick(); const now = performance.now(); g.clearRect(0, 0, W, H);
  if (phase === 'lobby') { const y = 11.2 * R; string(4 * R, W - 4 * R, y, INK, now - title.t < 900 ? now - title.t : 9e9, 9e9, .3 * R, 1.6 * R); }
  if (phase === 'sync') drawSync(now);
if (phase === 'lobby' || phase === 'result' && view.fin && view.fin.win) snow(now);
  if (phase === 'rec') drawRec(now);
  if (phase === 'result' && view.fin) { const a = now - view.fin.t, y = 11.2 * R; if (view.fin.win) string(4 * R, W - 4 * R, y, '#B80F35', a % 2600, 9e9, .35 * R, 1.1 * R); else { g.strokeStyle = INK; g.lineWidth = .3 * R; g.beginPath(); g.moveTo(4 * R, y - .6 * R); g.quadraticCurveTo(W / 2, y + 2.2 * R, W - 4 * R, y - .6 * R); g.stroke(); } }
  if (cur && ['ready', 'starting', 'play', 'pause'].includes(phase)) {
    garland(now); drawPlay(now);
    let cue = ''; if (resumeAt) cue = Math.max(1, Math.ceil((resumeAt - now) / 1000));
    else if (phase === 'play' && notes[0]) { const left = Math.ceil((notes[0].t - drawTime()) / Math.max(.6, song.beat)); if (left > 0 && left <= 4 && !cur.from) cue = left; }
    if ($('cue').textContent !== String(cue)) $('cue').textContent = cue;
  }
}

/* ---------- pages ---------- */
function paint() {
  const e = everyone(), ids = Object.keys(e).sort((a, b) => (e[a].j || 0) - (e[b].j || 0));
  if (phase === 'lobby') {
    const n = ids.filter(online).length; $('mk').disabled = !n; $('count').textContent = ids.length ? (n === 1 ? '1 player is in' : n + ' players are in') : 'Scan the code with your phone camera to join';
    $('people').classList.toggle('many', ids.length > 16);
$('people').replaceChildren(...ids.map(p => { const b = document.createElement('span'); b.className = 'tag' + (e[p].on ? '' : ' off'); b.append(e[p].n, cross(p)); return b; }));
  }
  if (phase === 'sync') paintSync();
  Own.paint(); $('nobots').style.display = Object.keys(bots).length ? '' : 'none';
  if (phase === 'board') {
    const played = teams.filter(t => t.score != null), top = Math.max(0, ...played.map(t => t.score)), next = teams.findIndex(t => t.score == null), done = next < 0;
    const champs = teams.map((t, i) => t.score === top ? i + 1 : 0).filter(Boolean);
    $('bh').textContent = done ? (teams.length === 1 ? `${top}% in tune` : champs.length > 1 ? `Teams ${champs.join(' and ')} share the win` : `Team ${champs[0]} is most in tune`) : played.length ? `Team ${next + 1}, you’re up` : 'Find your team';
    $('teams').replaceChildren(...teams.map((t, i) => {
      const d = document.createElement('div'); d.className = 'team' + (done && t.score === top ? ' best' : '');
      const h = document.createElement('h2'); h.textContent = 'Team ' + (i + 1); d.append(h);
      if (t.score != null) { const b = document.createElement('div'); b.className = 'big'; b.textContent = t.score + '%'; d.append(b); const m = t.m.reduce((x, p) => x + ((t.miss || {})[p] || 0), 0), k = document.createElement('div'); k.className = 'sum'; k.textContent = G.count(m, 'mistake', 'mistakes') + (t.speed > 1 ? ` at ${pct(t.speed)}` : ''); d.append(k); }
      const u = document.createElement('ul'); t.m.forEach(p => { const l = document.createElement('li'); l.append(nameOf(p), cross(p)); if (t.miss && t.miss[p] != null) { const c = document.createElement('span'); c.className = 'c'; c.textContent = t.miss[p]; c.title = G.count(t.miss[p], 'mistake', 'mistakes'); l.append(c); } if (!online(p)) l.className = 'off'; u.append(l); }); d.append(u);
      const b = document.createElement('button'); b.textContent = t.score == null ? 'Play' : 'Play again'; if (i === next) { b.className = 'main'; b.id = 'nextteam'; } b.onclick = () => prepare(i); d.append(b); return d;
    }));
    $('all').style.display = ids.filter(online).length > MAXTEAM ? '' : 'none'; $('all').className = done ? 'main' : '';
  }
  if (cur && ['ready', 'starting', 'play', 'pause'].includes(phase)) {
    const m = Object.keys(cur.assign), r = m.filter(p => ready.has(p)).length;
    $('ptitle').textContent = (cur.team === 'all' ? 'Everyone' : 'Team ' + (cur.team + 1)) + (phase === 'ready' ? (r < m.length ? `: tap your phone to check in, ${r} of ${m.length}` : ': all ready') : performance.now() < noteT ? `: ${ROW} in a row, one light is back` : song ? `, ${song.title}, ${pct(set.speed)}` : '');
    $('pick').style.display = phase === 'ready' ? '' : 'none'; chosen();
    $('start').style.display = phase === 'ready' ? '' : 'none'; $('back').style.display = phase === 'ready' ? '' : 'none'; $('pause').style.display = phase === 'play' ? '' : 'none';
    $('sheet').classList.toggle('on', phase === 'pause' && !resumeAt);
    if (phase === 'pause') { const w = lostWho.map(nameOf).join(', '); $('sh').textContent = w ? `${w} dropped out` : 'Paused'; $('sp').textContent = w ? 'The song goes on by itself when their phone is back. No light was lost.' : 'Nobody loses a light while the song is paused.'; $('resume').textContent = w ? 'Continue without them' : 'Continue'; }
  }
}
/* remove a player: first click asks, second click does it */
let sure = '', sureT = 0;
function cross(p) {
  const b = document.createElement('button'), n = nameOf(p); b.className = 'x' + (sure === p ? ' sure' : ''); b.textContent = sure === p ? 'Remove?' : '\u00D7'; b.title = 'Remove ' + n; b.setAttribute('aria-label', 'Remove ' + n);
  b.onclick = () => { clearTimeout(sureT); if (sure === p) { sure = ''; drop([p]); return; } sure = p; paint(); sureT = setTimeout(() => { sure = ''; paint(); }, 3000); }; return b;
}
function drop(list) {
  list.forEach(p => { if (bots[p]) delete bots[p]; else { delete players[p]; L.remove(net.ref(`rooms/${room}/players/${p}`)).catch(e => warn('Could not remove the player: ' + e.message)); } });
  if (teams.length) { place(); if (!teams.length && phase === 'board') { go('lobby'); publish(); } } paint();
}

$('mk').onclick = () => { makeTeams(); go('board'); publish(); };
$('shuffle').onclick = () => { if (teams.some(t => t.score != null) && !confirm('Shuffling clears the results so far. Continue?')) return; makeTeams(); paint(); publish(); };
$('tolobby').onclick = () => { if (teams.some(t => t.score != null) && !confirm('Going back clears the teams and results. Continue?')) return; teams = []; go('lobby'); publish(); };
$('all').onclick = () => prepare('all'); $('start').onclick = start; $('pause').onclick = () => halt([]); $('resume').onclick = resume;
$('back').onclick = () => { cur = null; go('board'); publish(); }; $('endround').onclick = () => finish(false, true);
$('rteams').onclick = () => { cur = null; go('board'); place(); paint(); publish(); }; $('again').onclick = () => prepare(cur.team);
const dlg = $('dlg'); document.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { chosen(); dlg.showModal(); });
$('done').onclick = () => dlg.close(); $('sydone').onclick = endSync; document.querySelectorAll('[data-sync]').forEach(b => b.onclick = startSync);
$('nobots').onclick = () => { drop(Object.keys(bots)); $('bots').textContent = 'Add 4 test players'; };
$('bots').onclick = () => { const n = ['Aru', 'Timur', 'Әлия', 'Marat', 'Dana', 'Yerlan', 'Olga', 'Sanzhar']; for (let i = 0; i < 4; i++) { const k = Object.keys(bots).length; bots['bot' + G.id(4)] = { n: n[k % 8] + (k > 7 ? ' ' + (1 + Math.floor(k / 8)) : ''), on: true, j: net.now() + k }; } if (phase === 'board') place(); paint(); $('bots').textContent = `Add 4 more (${Object.keys(bots).length})`; };
$('newroom').onclick = () => { if (!confirm('Everyone will have to scan a new code. Continue?')) return; L.set(net.ref(`rooms/${room}`), null).catch(() => {}).then(() => { G.store.set('wit_room', ''); location.reload(); }); };
addEventListener('pointerdown', () => Sound.unlock()); addEventListener('keydown', e => {
  if (dlg.open || e.repeat) return; Sound.unlock(); if (e.key !== ' ' || phase !== 'rec' && /^(BUTTON|SELECT|INPUT)$/.test(e.target.tagName)) return; e.preventDefault();
  if (phase === 'rec') Own.space(); else if (phase === 'lobby') $('mk').click(); else if (phase === 'board' && $('nextteam')) $('nextteam').click(); else if (phase === 'sync') endSync(); else if (phase === 'ready') start(); else if (phase === 'play') halt([]); else if (phase === 'pause') resume(); else if (phase === 'result') $('rteams').click();
});
$('full').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
/* keep the laptop awake during the party */
let lock = null; const awake = async () => { try { if ('wakeLock' in navigator && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch (e) {} };
addEventListener('pointerdown', awake); document.addEventListener('visibilitychange', awake); awake();
requestAnimationFrame(frame); go('lobby'); open();
window.__t = { get s() { return { off: net.now() - Date.now(), at: ctxTime(), phase, lives, room, notes, cur, teams, players, taps, song, streak, set, t: cur && phase === 'play' ? judgeTime() : null }; } };
})();
