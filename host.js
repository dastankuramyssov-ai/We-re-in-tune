/* We're in tune: the big screen. It runs the song, keeps the lives and decides the result. */
(function () {
'use strict';
const $ = i => document.getElementById(i), G = window.Game, L = window.Lib, E = G.emb; // E(id) = one emblem: shape, color and name
const MAXTEAM = 8, TRAVEL = 4;
const INK = '#16243F', FROST = '#9DB7C9', SNOW = '#F7FBFD';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- settings ---------- */
const DEF = { song: 'jingle', lives: 5, win: 0.4, speed: 1, vol: 0.8, sync: 0, view: 'one', ring: 'all' };
let set = Object.assign({}, DEF); try { Object.assign(set, JSON.parse(G.store.get('wit2_set') || G.store.get('wit_set') || '{}')); } catch (e) {}
const SPEEDS = [1, 1.5, 2, 3], pct = v => Math.round(v * 100) + '%';
if (!SPEEDS.includes(set.speed)) set.speed = 1;
const keep = () => G.store.set('wit2_set', JSON.stringify(set));
const songLists = document.querySelectorAll('.songs'), speedBars = document.querySelectorAll('.speeds'); // Settings and the check-in screen show the same choice
songLists.forEach(l => { [['winter', 'New Year and winter'], ['any', 'For any day']].forEach(([g, name]) => { const o = document.createElement('optgroup'); o.label = name; Object.keys(G.SONGS).filter(k => G.SONGS[k].group === g).forEach(k => o.append(new Option(G.SONGS[k].title + (G.SONGS[k].by ? `, ${G.SONGS[k].by}` : ''), k))); l.append(o); });
  const o = document.createElement('optgroup'); o.label = 'Your own'; o.append(new Option('Your own song', 'own')); l.append(o); });
if (!G.SONGS[set.song] && set.song !== 'own') set.song = DEF.song;
speedBars.forEach(bar => SPEEDS.forEach(v => { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.textContent = pct(v); b.dataset.v = v; b.onclick = () => { set.speed = v; keep(); chosen(); if (want) hear(true); }; bar.append(b); }));
const show = { lives: v => v == 1 ? '1, perfect' : v, win: v => '±' + (+v).toFixed(2) + ' s', vol: v => Math.round(v * 100) + '%',
  sync: v => +v === 0 ? '0' : Math.abs(v) + (v > 0 ? ' ms earlier' : ' ms later') };
['lives', 'win', 'vol', 'sync'].forEach(k => {
  const el = $('s_' + k), paint = () => { if (show[k]) el.nextElementSibling.textContent = show[k](el.value); };
  el.value = set[k]; paint();
  el.addEventListener('input', () => { set[k] = +el.value; paint(); keep(); if (k === 'vol') Sound.vol(); if (k === 'sync') resync(); if (k === 'lives' && phase === 'ready') lives = full = lights(); });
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
    pluck: (m, t) => { tone(bus, 'triangle', hz(m), t, .26, .34, bend); tone(bus, 'sawtooth', hz(m), t, .1, .06, bend); tone(bus, 'sine', hz(m - 12), t, .3, .2, bend); tone(bus, 'sine', hz(m + 12), t, .12, .07, bend); },
    full: (m, t, d) => { bell(bus, m, t, d, .22, bend); tone(bus, 'triangle', hz(m - 12), t, Math.max(.4, d * 1.3), .12, bend); tone(bus, 'sine', hz(m + 12), t, .4, .06, bend); }
  };
  /* drums for the songs that are not about winter; the winter songs keep their sleigh bells */
  const noisy = (to, t, type, f, g, d) => { const s = ctx.createBufferSource(), h = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; s.loop = true; h.type = type; h.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(h).connect(a).connect(to); s.start(t); s.stop(t + d + .02); };
  const boom = (to, t, g, f) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.setValueAtTime(f || 125, t); o.frequency.exponentialRampToValueAtTime((f || 125) * .4, t + .1); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0004, t + .2); o.connect(a).connect(to); o.start(t); o.stop(t + .22); };
  const snare = (to, t, g) => { noisy(to, t, 'highpass', 1700, g, .12); tone(to, 'triangle', 196, t, .08, g * .7, null); };
  function drums(s, q) {
    const first = s.pulse.findIndex(p => !p.intro), n = s.pulse.length - first; let part = null;
    s.pulse.forEach((p, i) => {
      const { t, b, d } = p, u = p.intro ? 0 : (i - first) / n; // u = how far the song is
      if (s.kit === 'bells') { q.push([t, x => shaker(bus, x, b ? .07 : .13)]); if (d >= .28) q.push([t + d / 2, x => shaker(bus, x, .035)]); return; }
      if (p.intro) return; const loud = s.kit === 'troll' ? .25 + .75 * u : u < .3 ? .65 : 1;
      if (b % 2 === 0) q.push([t, x => boom(bus, x, (b ? .34 : .46) * loud, s.kit === 'troll' ? 96 : 125)]); else if (s.kit !== 'troll' || u > .32) q.push([t, x => snare(bus, x, .13 * loud)]);
      if (s.kit === 'galop' && d >= .2) q.push([t + d / 2, x => shaker(bus, x, .06)]);
      if (s.kit === 'march' && u > .33 && b === 3 && d >= .3) { q.push([t + d / 2, x => snare(bus, x, .06)]); q.push([t + d * .75, x => snare(bus, x, .08)]); }
      if (s.kit === 'troll' && u > .5 && d >= .14) q.push([t + d / 2, x => shaker(bus, x, .05 + .05 * u)]);
      if (part !== null && Math.abs(part - d) > 1e-6 && u > .3) q.push([t, x => noisy(bus, x, 'highpass', 4200, .16 * loud, 1.1)]); part = d; // a cymbal when the tempo jumps
    });
  }
  function plan(s) {
    if (s.audio) return [];
    const q = [];
    s.melody.forEach(n => q.push([n.t, t => n.voice ? VOICE[n.voice](n.m, t, n.d) : bell(bus, n.m, t, n.d, .24, bend)]));
    s.chords.forEach(c => {
      const v = c.soft ? .55 : 1, half = b => s.bar === 4 && b >= 2 ? c.half : c.notes;
      q.push([c.t, t => tone(bus, 'triangle', hz(c.notes[0] - 12), t, Math.max(.22, c.d * 1.7), .34 * v, bend)]);
      if (s.bar === 4) q.push([c.t + 2 * c.d, t => tone(bus, 'triangle', hz((c.half === c.notes ? c.notes[2] : c.half[0]) - 12), t, Math.max(.22, c.d * 1.5), .28 * v, bend)]);
      for (let b = 1; b < s.bar; b += s.bar === 4 ? 2 : 1) half(b).forEach(m => q.push([c.t + b * c.d, t => tone(bus, 'sine', hz(m + 12), t, .3, .055, bend)]));
    });
    drums(s, q);
    const step = Math.max(1, Math.round(.45 / s.beat)); // the count-in stays countable at any speed
    for (let b = 0; b < s.intro * s.bar; b += step) q.push([b * s.beat, t => tone(bus, 'sine', b % s.bar ? 880 : 1320, t, .09, .16, null)]);
    s.finale.forEach((m, i) => q.push([s.end + i * .07, t => bell(bus, m, t, 1.4, .2, bend)])); if (s.kit !== 'bells') q.push([s.end, t => { boom(bus, t, .5); noisy(bus, t, 'highpass', 4200, .2, 1.4); }]);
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
let em = {}, line = [], full = 5, crowd = false; // line: lane -> player; em: player -> emblem; full: lights at the start of the round; crowd: more people than fit in one row
let song = null, notes = [], lives = 5, ready = new Set(), resumeAt = 0, lostWho = [], offs = {}, dead = false, finishing = false, skip = new Set(), streak = 0, noteT = 0;
const everyone = () => Object.assign({}, players, bots);
const person = p => players[p] || bots[p], nameOf = p => (person(p) || { n: '?' }).n;
const online = p => { const x = person(p); return !!x && x.on; };

function publish(extra) {
  const s = { phase, teams: teams.map(t => ({ m: t.m, score: t.score == null ? null : t.score, miss: t.miss, speed: t.speed })), em, at: Math.round(net.now()) };
  if (cur) s.cur = cur; if (phase === 'sync') s.sync = sync;
  Object.assign(s, extra || {});
  return L.set(net.ref(`rooms/${room}/state`), JSON.stringify(s)).then(() => warn(''), e => warn(/permission/i.test(e.message) ? 'The database refused the game. Publish the rules in Firebase: Realtime Database, Rules tab.' : 'Could not save to the database: ' + e.message));
}
let soonT = 0; const soon = () => { clearTimeout(soonT); soonT = setTimeout(() => publish(), 120); }; // several changes at once become one message
/* ---------- emblems: everybody has one of their own, all evening, and may choose another one that is free ---------- */
function dress() {
  const e = everyone(), used = new Set(), n = {}, count = i => { used.add(i); n[E(i).color] = (n[E(i).color] || 0) + 1; }; let ch = false;
  Object.keys(em).forEach(p => { if (!e[p] || used.has(em[p])) { delete em[p]; ch = true; } else count(em[p]); });
  Object.keys(e).filter(p => em[p] == null).sort((a, b) => (e[a].j || 0) - (e[b].j || 0)).forEach(p => {
    let free = Array.from({ length: G.EMBLEMS }, (_, i) => i).filter(i => !used.has(i)); if (!free.length) { let i = G.EMBLEMS; while (used.has(i)) i++; free = [i]; }
    const min = Math.min(...free.map(i => n[E(i).color] || 0)); free = free.filter(i => (n[E(i).color] || 0) === min); // colors nobody has yet come first
    em[p] = free[Math.floor(Math.random() * free.length)]; count(em[p]); ch = true;
  });
  if (ch && room) soon();
}
function choose(p, id) {
  if (!person(p) || !Number.isInteger(id) || id < 0 || id >= G.EMBLEMS || em[p] === id || Object.keys(em).some(q => em[q] === id)) return;
  if (cur && p in cur.assign && ['ready', 'starting', 'play', 'pause'].includes(phase)) return; // not in the middle of the own round
  em[p] = id; if (phase === 'lobby' || phase === 'board') { Sound.pluck(plucks++); pluckTitle(); } soon(); paint();
}
const badge = id => { const i = document.createElement('i'); i.className = 'em'; i.style.background = E(id).hex; i.innerHTML = G.svg(id); i.title = E(id).what; return i; };
function warn(t) { $('warn').textContent = t; $('warn').classList.toggle('on', !!t); }
function go(p) { phase = p; seat(p); ['lobby', 'board', 'sync', 'rec', 'play', 'result', 'awards'].forEach(v => $(v).classList.toggle('on', v === (p === 'ready' || p === 'pause' ? 'play' : p))); paint(); }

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
  let old = fresh ? '' : G.store.get('wit2_room') || '';
  if (/^[A-Z]{4}$/.test(old)) {
    try { const s = await Promise.race([L.get(net.ref(`rooms/${old}`)), new Promise((_, x) => setTimeout(x, 8000))]); const v = s.val(), st = v && v.state && JSON.parse(v.state);
      if (st && Math.abs(net.now() - st.at) < 12 * 3600e3) { room = old; players = v.players || {}; teams = (st.teams || []).map(t => ({ m: t.m.filter(p => players[p]), score: t.score, miss: t.miss, speed: t.speed })).filter(t => t.m.length); em = Object.fromEntries(Object.entries(st.em || {}).filter(([p]) => players[p])); }
    } catch (e) {}
  }
  try { const v = JSON.parse(G.store.get(statsKey) || '{}'); if (room && v.room === room) stats = v.stats || {}; } catch (e) {}
  if (!room) { const a = 'ABCDEFGHJKLMNPRSTUVWXYZ'; room = [...crypto.getRandomValues(new Uint8Array(4))].map(x => a[x % a.length]).join(''); G.store.set('wit2_room', room); await Promise.race([L.set(net.ref(`rooms/${room}`), null).catch(() => {}), new Promise(r => setTimeout(r, 4000))]); }
  qrs(); cur = null; go(teams.length ? 'board' : 'lobby'); publish(); net.tune(room, 'host', 6);
  L.onValue(net.ref(`rooms/${room}/players`), s => {
    const v = Object.fromEntries(Object.entries(s.val() || {}).filter(x => x[1] && x[1].n)), fresh = Object.keys(v).filter(p => !players[p]); players = v;
    fresh.forEach(() => { Sound.pluck(plucks++); pluckTitle(); }); dress();
    if (phase === 'board' || (phase !== 'lobby' && teams.length)) place();
    checkLine(); paint();
  });
  L.onChildAdded(net.ref(`rooms/${room}/taps`), s => { const v = s.val(); if (v && v.k === 'm') { choose(v.p, v.n); L.remove(s.ref).catch(() => {}); } else onTap(v); });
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
  Sound.on(); dress(); const m = (team === 'all' ? Object.keys(everyone()) : teams[team].m).filter(online);
  if (!m.length) { warn('Nobody in this team is connected.'); setTimeout(() => warn(''), 3000); return; }
  if (team === 'all') m.sort((a, b) => nameOf(a).localeCompare(nameOf(b))); // people find themselves faster
  const k = m.length, assign = {}; line = m; m.forEach((p, i) => assign[p] = i); // one lane, one emblem and own squares for every single player
  const round = Math.floor(net.now());
  cur = { round, team, assign, em: m.map(p => em[p]), colors: k }; crowd = k > 8;
  L.set(net.ref(`rooms/${room}/taps`), null).catch(() => {});
  ready = new Set(Object.keys(bots)); skip = new Set(); lives = full = lights(); notes = []; dead = finishing = paused = false; offs = {}; streak = 0; song = null;
  view.reset(k); $('cue').textContent = ''; $('sheet').classList.remove('on'); go('ready'); publish(); net.tune(room, 'host', 4);
}
/* The more people on the line, the more squares, so the more lights: about one mistake for each of them. One light stays one light. */
const lights = () => { const k = cur ? cur.colors : 0; return set.lives === 1 || k <= 8 ? set.lives : Math.min(40, Math.max(set.lives, Math.round(set.lives * k / 5))); };
const goal = () => crowd ? 15 : 30; // so many good squares without a mistake give one light back
/* song and speed can be picked in Settings and on the check-in screen */
function chosen() {
  songLists.forEach(l => { l.value = set.song; }); document.querySelectorAll('.speeds button').forEach(b => b.setAttribute('aria-checked', +b.dataset.v === set.speed)); document.querySelectorAll('#s_view button').forEach(b => b.setAttribute('aria-checked', b.dataset.v === set.view)); document.querySelectorAll('#s_ring button').forEach(b => b.setAttribute('aria-checked', b.dataset.v === set.ring));
}
document.querySelectorAll('#s_ring button').forEach(b => { b.onclick = () => { set.ring = b.dataset.v; keep(); chosen(); }; });
document.querySelectorAll('#s_view button').forEach(b => { b.onclick = () => { set.view = b.dataset.v; keep(); chosen(); }; });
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
  const rule = G.pace(set.speed, set.win); cur.win = rule.win; cur.early = rule.early; cur.ring = set.ring === 'on' || set.ring === 'all' && cur.team === 'all'; view.travel = rule.travel; lives = full = lights();
  try { song = set.song === 'own' ? await Own.song(set.speed) : G.buildSong(set.song, set.speed); } catch (e) { phase = 'ready'; paint(); warn('The audio file could not be opened. Choose it again in Settings.'); return; }
  const chart = G.makeChart(song, cur.colors, cur.round % 1e9, rule.gap);
  notes = chart.map(([t, c], i) => ({ i, t, c, s: 'due', hit: new Set() })); rest(line.filter(p => !online(p)));
  if (crowd && notes.length > 1) { const d = notes.slice(1).map((n, i) => n.t - notes[i].t).sort((a, b) => a - b); view.travel = clamp(11.5 * d[Math.floor(d.length * .05)], Math.min(2.6, rule.travel), rule.travel); } // closer squares move faster, so the emblems stay large
  view.begin();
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
/* a run of good squares gives one light back, which keeps the long songs alive */
function good(n) { n.s = 'hit'; n.at = performance.now(); n.who = who(n.c); view.pluck(n.c); if (++streak >= goal()) { streak = 0; if (lives < full) { lives++; view.gift = performance.now(); Sound.gift(); noteT = performance.now() + 2600; paint(); setTimeout(paint, 2700); } } }
/* mistakes of one person: own squares that were decided without their tap */
function mistakes() { const r = {}; Object.keys(cur.assign).forEach(p => r[p] = 0); notes.forEach(n => { if (n.s === 'hit' || n.s === 'miss') (n.who || []).forEach(p => { if (!n.hit.has(p) || n.s === 'miss' && n.early) r[p]++; }); }); return r; }
const who = c => { const p = line[c]; return skip.has(p) ? [] : [p]; };
function onTap(v) {
  if (phase === 'sync') { if (v && v.k === 's' && sync && v.r === sync.round) heard(v.p, v.d); return; }
  if (!cur || !v || v.r !== cur.round) return;
  if (v.k === 'w') { if (phase === 'ready' || phase === 'play') cheer(v.p, v.n); return; }
  if (!(v.p in cur.assign)) return;
  if (v.k === 'r') { if (phase === 'ready') { ready.add(v.p); view.pluck(cur.assign[v.p]); Sound.pluck(cur.assign[v.p]); paint(); } return; }
  if (phase !== 'play' && phase !== 'pause' || dead) return;
  const n = notes[v.n]; if (!n || n.c !== cur.assign[v.p]) return; // a tap counts only for the own squares
  if (v.k === 'e') { if (n.s === 'due') miss(n); return; }
  if (v.k !== 'h' || n.hit.has(v.p)) return;
  n.hit.add(v.p); (offs[v.p] = offs[v.p] || []).push(Math.abs(v.d));
  if (n.s === 'due') good(n);
  else if (n.s === 'miss' && !n.early) { lives++; n.gone = false; n.px = null; good(n); } // the signal was late, not the player
}
function miss(n) {
  n.early = judgeTime() < n.t + cur.win; n.s = 'miss'; n.at = performance.now(); n.who = who(n.c); streak = 0; lives--; view.lost = performance.now(); view.slack(n.c); Sound.sour();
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
  const hits = notes.filter(n => n.s === 'hit').length, all = notes.filter(n => n.s !== 'void').length, score = all ? Math.round(100 * hits / all) : 0;
  if (cur.team !== 'all' && teams[cur.team] && !stopped) { const t = teams[cur.team]; if (t.score == null || score >= t.score) { t.score = score; t.miss = mistakes(); t.speed = set.speed; } } // the better run counts
  if (stopped) { cur = null; go('board'); publish(); return; }
  const best = Object.keys(offs).filter(p => offs[p].length >= 3 && !bots[p]).map(p => [p, offs[p].reduce((a, b) => a + b, 0) / offs[p].length]).sort((a, b) => a[1] - b[1])[0];
  const miss = mistakes(), e = everyone(), row = Object.keys(miss).filter(p => e[p] && !skip.has(p)).sort((a, b) => miss[a] - miss[b] || nameOf(a).localeCompare(nameOf(b))), total = row.reduce((x, p) => x + miss[p], 0);
  $('rh').textContent = win ? 'In tune' : 'Out of tune';
  $('rn').textContent = `${score}% in tune${cur.team === 'all' ? ' together' : ''}, ${total ? G.count(total, 'mistake', 'mistakes') + (cur.team === 'all' ? ' in total' : '') : 'no mistakes'}`;
  $('rp').textContent = (win ? `Finished ${song.title} at ${pct(set.speed)} speed with ${lives} of ${full} lights left.` : `The garland went dark during ${song.title} at ${pct(set.speed)} speed.`) + (best ? ` Most precise: ${nameOf(best[0])}, ${Math.round(best[1])} ms from the beat on average.` : '');
  $('rl').className = row.length > 45 ? 'many six' : row.length > 28 ? 'many five' : row.length > 8 ? 'many' : '';
  $('rl').replaceChildren(...row.map(p => { const c = cur.assign[p], d = document.createElement('div'); d.className = 'who' + (miss[p] ? '' : ' clean'); const i = document.createElement('i'); i.className = 'chip'; i.style.background = E(cur.em[c]).hex; i.innerHTML = G.svg(cur.em[c]); const x = document.createElement('div'), n = document.createElement('b'), k = document.createElement('span'); n.textContent = nameOf(p); k.textContent = miss[p] ? G.count(miss[p], 'mistake', 'mistakes') : 'No mistakes'; x.append(n, k); d.append(i, x); return d; }));
  remember(miss); view.finale(win); delete cur.chart; go('result'); if (row.length > 8) shrink($('rl'), 1, H - 1.1 * R); else $('rl').style.fontSize = ''; if (!calm && tr.animate) tr.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.06)', offset: .7 }, { transform: 'none' }], { duration: 560, easing: 'ease-out' }); publish({ win, score, miss });
}

/* ---------- awards: small prizes for the end of the evening ---------- */
let stats = {}; const statsKey = 'wit2_stats';
const stat = p => stats[p] || (stats[p] = { hit: 0, miss: 0, off: 0, n: 0, cheer: 0 });
const saveStats = () => G.store.set(statsKey, JSON.stringify({ room, stats }));
function clearStats() { stats = {}; saveStats(); }
function remember(miss) { // called once after every finished round
  Object.keys(cur.assign).filter(p => !skip.has(p)).forEach(p => { const s = stat(p); s.miss += miss[p] || 0; (offs[p] || []).forEach(d => { s.off += d; s.n++; s.hit++; }); }); saveStats();
}
function awards() {
  const real = Object.keys(stats).filter(p => players[p]), all = real.length ? real : Object.keys(stats).filter(p => bots[p]), out = [], won = new Set();
  const give = (icon, name, list, text) => { const w = list.find(p => !won.has(p)) || list[0]; if (!w) return; won.add(w); out.push({ icon: em[w] == null ? icon : em[w], name, p: w, who: nameOf(w), text: text(stats[w]) }); }; // everybody gets one prize at most, if possible
  const best = Math.max(-1, ...teams.map(t => t.score == null ? -1 : t.score)), top = teams.map((t, i) => t.score === best ? i : -1).filter(i => i >= 0);
  if (best >= 0) out.push({ icon: 0, name: top.length > 1 ? 'Teams of the evening' : 'Team of the evening', m: top.flatMap(i => teams[i].m), who: top.length > 1 ? 'Teams ' + top.map(i => i + 1).join(' and ') : 'Team ' + (top[0] + 1), text: `${best}% in tune` });
  give(7, 'Sharpest ear', all.filter(p => stats[p].n >= 5).sort((a, b) => stats[a].off / stats[a].n - stats[b].off / stats[b].n), s => `${Math.round(s.off / s.n)} ms from the beat on average`);
  give(3, 'Best decorator', all.filter(p => stats[p].hit >= 5).sort((a, b) => stats[a].miss / (stats[a].hit + stats[a].miss) - stats[b].miss / (stats[b].hit + stats[b].miss) || stats[b].hit - stats[a].hit), s => `${s.hit} good taps, ${s.miss ? G.count(s.miss, 'mistake', 'mistakes') : 'no mistakes'}`);
  give(6, 'Loudest supporter', all.filter(p => stats[p].cheer >= 3).sort((a, b) => stats[b].cheer - stats[a].cheer), s => `${s.cheer} greetings from the audience`);
  return out;
}
function showAwards() {
  const l = awards(); if (!l.length) return;
  $('aw').style.gridTemplateColumns = `repeat(${l.length}, 1fr)`;
  $('aw').replaceChildren(...l.map((a, i) => { const d = document.createElement('div'), b = document.createElement('i'), h = document.createElement('span'), n = document.createElement('b'), t = document.createElement('p'); d.className = 'prize'; d.style.setProperty('--i', i); b.style.background = E(a.icon).hex; b.innerHTML = G.svg(a.icon); h.textContent = a.name; n.textContent = a.who; t.textContent = a.text; d.append(b, h, n, t); return d; }));
  go('awards'); Sound.on(); l.forEach((_, i) => setTimeout(() => { if (phase === 'awards') Sound.pluck(i * 2 + 1); }, 350 + i * 550)); setTimeout(() => { if (phase === 'awards') Sound.gift(); }, 500 + l.length * 550);
  publish({ prizes: l.map(a => ({ name: a.name, text: a.text, m: a.m || [a.p] })) });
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
  const idb = (mode, f, name) => new Promise((ok, no) => { const o = indexedDB.open(name || 'wit2', 1); o.onupgradeneeded = () => o.result.createObjectStore('own'); o.onerror = () => no(o.error); o.onsuccess = () => { const q = f(o.result.transaction('own', mode).objectStore('own')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }; });
  const save = () => idb('readwrite', s => s.put(rec, 'song')).catch(() => {});
  try { idb('readonly', s => s.get('song')).then(r => r || idb('readonly', s => s.get('song'), 'wit')).then(r => { if (r && r.blob) { rec = r; paint(); } }, () => {}); } catch (e) {}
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
const rest = list => list.forEach(p => { skip.add(p); notes.forEach(n => { if (line[n.c] === p && n.s === 'due') n.s = 'void'; }); }); // squares of an absent phone do not count
function checkLine() {
  if (!cur || !cur.assign) return;
  const gone = line.filter(p => !online(p) && !skip.has(p));
  if (phase === 'play') {
    const t = judgeTime(); line.forEach((p, c) => { if (!online(p) || !skip.has(p)) return; skip.delete(p); notes.forEach(n => { if (n.c === c && n.s === 'void' && n.t > t + 2) n.s = 'due'; }); }); // a phone that is back plays on
    if (gone.length) { if (cur.team === 'all') rest(gone); else halt(gone); } // a team waits for its player, a crowd plays on
  }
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
/* Two canvases: the winter hills are painted once, only the moving things are painted again for every picture. */
const cv = $('c'), g = cv.getContext('2d'), TAU = Math.PI * 2;
const shapes = {}, icon = (x, id, size) => { const e = E(id), [a, b, w] = e.view, q = size / w; x.scale(q, q); x.translate(-a - w / 2, -b - w / 2); return shapes[id] || (shapes[id] = new Path2D(e.icon)); }; // ready to be painted around the middle
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), deep = h => { let c = rgb(h); while (c[0] * .3 + c[1] * .59 + c[2] * .11 > 138) c = c.map(v => v * .94); return `rgb(${c.map(Math.round)})`; }; // light colors need more depth on white
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), soft = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
let W = 0, H = 0, R = 16, D = 1, lite = false; // R = one rem, D = pixels per unit, lite = slow computer, fewer effects
/* pictures that never change are painted once and then only copied */
const stock = new Map();
function pic(key, w, h, paintIt) {
  let p = stock.get(key);
  if (!p) { p = document.createElement('canvas'); p.width = Math.max(1, Math.ceil(w * D)); p.height = Math.max(1, Math.ceil(h * D)); const x = p.getContext('2d'); x.setTransform(D, 0, 0, D, p.width / 2, p.height / 2); paintIt(x); p.w = p.width / D; p.h = p.height / D; if (stock.size > 1400) stock.delete(stock.keys().next().value); stock.set(key, p); }
  return p;
}
const put = (p, x, y, a) => { if (a != null) g.globalAlpha = clamp(a, 0, 1); g.drawImage(p, x - p.w / 2, y - p.h / 2, p.w, p.h); g.globalAlpha = 1; };
function size() {
  W = innerWidth; H = innerHeight; D = lite ? Math.min(devicePixelRatio || 1, 1) * .75 : Math.min(devicePixelRatio || 1, clamp(Math.sqrt(4.2e6 / (W * H)), 1, 1.5));
  cv.width = Math.round(W * D); cv.height = Math.round(H * D); g.setTransform(D, 0, 0, D, 0, 0); R = parseFloat(getComputedStyle(document.documentElement).fontSize); stock.clear(); hills(); seat(phase);
}
function hills() {
  const b = $('bg'), x = b.getContext('2d'), r = G.rng(11); b.width = W; b.height = H;
  const ridge = (y, amp, w, seed) => q => y + amp * Math.sin(q / (w * R) + seed) + amp * .5 * Math.sin(q / (w * .43 * R) + seed * 2.7);
  const fill = (f, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); for (let q = 0; q <= W + 8; q += 8) x.lineTo(q, f(q)); x.lineTo(W + 8, H); x.fill(); };
  const fir = (q, y, s, col) => { x.fillStyle = col; x.beginPath(); for (const [a, h, w] of [[0, .5, .34], [.28, .72, .42], [.52, 1, .5]]) { x.moveTo(q, y - s + s * a); x.lineTo(q + s * w * .8, y - s + s * h); x.lineTo(q - s * w * .8, y - s + s * h); x.closePath(); } x.fill(); };
  const far = ridge(H - 10.5 * R, 1.5 * R, 13, 1), near = ridge(H - 5.2 * R, 1.1 * R, 17, 4);
  fill(far, '#D0E1EC'); for (let i = 0; i < 26; i++) { const q = r() * W, s = (1.6 + r() * 1.9) * R; fir(q, far(q) + .4 * R, s, '#BDD3E1'); }
  fill(near, '#EAF3F8'); for (let i = 0; i < 9; i++) { const q = r() * W, s = (2.2 + r() * 2) * R; fir(q, near(q) + .5 * R, s, '#CADCE7'); }
}

const title = { a: 0, t: 0 }; function pluckTitle() { title.a = 1; title.t = performance.now(); }
const view = {
  k: 0, lanes: [], fin: null, travel: TRAVEL, gift: -9e9, lost: -9e9, hitAt: -9e9, hitC: 0, missAt: -9e9, began: -9e9, gap: .6, land: null,
  reset(k) { this.k = k; this.lanes = Array.from({ length: k }, () => ({ hit: -9e9, slack: -9e9, lift: 0 })); this.hitAt = this.missAt = this.lost = this.began = -9e9; bits.length = flying.length = cheers.length = 0; },
  pluck(c) { if (this.lanes[c]) this.lanes[c].hit = performance.now(); }, slack(c) { if (this.lanes[c]) this.lanes[c].slack = performance.now(); },
  /* everything about a round that can be worked out before the first picture */
  begin() { this.began = performance.now(); const d = notes.slice(1).map((n, i) => n.t - notes[i].t).sort((a, b) => a - b); this.gap = d.length ? d[Math.floor(d.length * .05)] : .6; this.land = landscape(song); plant(notes.length); seat('starting'); if (tr.animate) tr.animate([{ opacity: 0 }, { opacity: 1 }], 500); },
  finale(win) { flying.splice(0).forEach(f => hang(f.i, f.c)); notes.forEach(n => { if (n.s === 'hit' && !n.gone) { n.gone = true; hang(n.i, cur.em[n.c]); } }); if (win) lightStar(); this.fin = { win, t: performance.now() }; }
};
const lined = () => set.view !== 'lanes' || crowd; // a line for each player has room for ten at most

/* ---------- small pictures ---------- */
function emblem(c, ghost, size) { // c = number of the emblem; painted once in every size that is needed
  const px = Math.max(8, Math.round(size * D)), s = px / D;
  return pic((ghost ? 'g' : 'e') + c + '/' + px, s * 1.06, s * 1.06, x => {
    x.beginPath(); x.roundRect(-s / 2, -s / 2, s, s, s * .14); x.fillStyle = ghost ? SNOW : E(c).hex; x.fill(); x.lineWidth = s * .036; x.strokeStyle = INK; x.stroke();
    x.fillStyle = ghost ? deep(E(c).hex) : E(c).ink; x.fill(icon(x, c, s * .68));
  });
}
function tile(c, x, y, s, o) { // o.base = the size at rest, when s is changing
  o = o || {}; const p = emblem(c, o.ghost, o.base || s), w = p.w * (o.base ? s / o.base : 1); if (o.a != null) g.globalAlpha = clamp(o.a, 0, 1);
  if (o.rot) { g.save(); g.translate(x, y); g.rotate(o.rot); g.drawImage(p, -w / 2, -w / 2, w, w); g.restore(); } else g.drawImage(p, x - w / 2, y - w / 2, w, w);
  g.globalAlpha = 1;
}
function fit(t, max) { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
function word(t, px, max) {
  const key = `t${px.toFixed(1)}/${Math.round(max)}/${t}`; if (stock.has(key)) return stock.get(key);
  g.font = `700 ${px}px Onest, sans-serif`; const s = fit(t, max), w = g.measureText(s).width;
  return pic(key, w + px * .3, px * 1.5, x => { x.font = `700 ${px}px Onest, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK; x.fillText(s, 0, px * .04); });
}
/* one string: it swings when plucked and sags when a square is missed */
function string(x0, x1, y, col, hitAge, slackAge, w, big) {
  const amp = hitAge < 900 && !calm ? (big || .55 * R) * Math.exp(-hitAge / 240) * Math.cos(hitAge / 17) : 0;
  const sag = slackAge < 1100 ? 1.5 * R * Math.sin(Math.min(1, slackAge / 150) * Math.PI / 2) * Math.max(0, 1 - Math.max(0, slackAge - 150) / 950) : 0;
  g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + amp * 2 + sag * 2, x1, y); g.stroke();
}
function bulb(on) {
  return pic(on ? 'on' : 'off', 2.4 * R, 4.2 * R, x => {
    x.fillStyle = INK; x.fillRect(-.35 * R, -1.9 * R, .7 * R, .8 * R); x.beginPath(); x.ellipse(0, -.1 * R, .95 * R, 1.2 * R, 0, 0, TAU); x.fillStyle = on ? '#FFC21A' : '#B9CBD8'; x.fill(); x.lineWidth = .16 * R; x.strokeStyle = INK; x.stroke();
    if (on) { x.beginPath(); x.ellipse(-.3 * R, -.5 * R, .18 * R, .36 * R, .4, 0, TAU); x.fillStyle = '#fff'; x.fill(); }
  });
}
function garland(now) { // the lives
  const n = full, x0 = W * .36, x1 = W - 4 * R, y0 = 1.6 * R, dip = 2.9 * R, la = now - view.lost, z = clamp((x1 - x0) * .92 / (n * 2.3 * R), .3, 1);
  g.strokeStyle = INK; g.lineWidth = .16 * R; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 + dip * 2, x1, y0); g.stroke();
  for (let i = 0; i < n; i++) {
    const u = (i + 1) / (n + 1), x = x0 + (x1 - x0) * u, y = y0 + 4 * dip * u * (1 - u) + 1.8 * R * z, flick = i === lives && la < 620; // a dying light flickers
    const on = i < lives || flick && Math.sin(la / 24) > la / 620 * 2 - 1, up = z * (i === lives - 1 && now - view.gift < 700 ? 1 + Math.sin((now - view.gift) / 700 * Math.PI) * .45 : 1), p = bulb(on);
    g.drawImage(p, x - p.w * up / 2, y - p.h / 2 * up, p.w * up, p.h * up);
  }
}
/* sparks and snow puffs: at most 70, their place follows from their age */
const bits = [];
function burst(x, y, cols, n, power, fall) { if (lite || calm) n = Math.min(n, 3); for (let i = 0; i < n && bits.length < 70; i++) { const a = Math.random() * TAU, v = power * (.4 + Math.random() * .6); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * .4, g: fall, r: (.16 + Math.random() * .22) * R, c: cols[i % cols.length], at: performance.now(), life: 420 + Math.random() * 380 }); } }
function drawBits(now) {
  for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i], u = (now - b.at) / 1000; if (now - b.at > b.life) { bits.splice(i, 1); continue; } g.globalAlpha = 1 - (now - b.at) / b.life; g.fillStyle = b.c; g.beginPath(); g.arc(b.x + b.vx * u, b.y + b.vy * u + b.g * u * u / 2, b.r, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
}
const flakes = Array.from({ length: 46 }, () => [Math.random(), Math.random(), .12 + Math.random() * .22, .5 + Math.random()]);
function snow(now, n) { if (calm) return; g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < n; i++) { const [x, y, r, v] = flakes[i], px = (x + Math.sin(now / 3000 * v + y * 9) * .012) * W, py = ((y + now / 42000 * v) % 1) * (H + 2 * R) - R; g.moveTo(px + r * R, py); g.arc(px, py, r * R, 0, TAU); } g.fill(); }

/* ---------- the New Year tree: every good tap hangs one decoration, a mistake leaves a gap ---------- */
const TW = 17.4, TH = 23; let tree = null; const flying = [];
function plant(n) {
  const cvs = document.createElement('canvas'), U = 27 * R * D / TH, x = cvs.getContext('2d'); cvs.width = Math.ceil(TW * U); cvs.height = Math.ceil(TH * U); x.setTransform(U, 0, 0, U, .2 * U, .3 * U); x.lineJoin = x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = .24;
  x.fillStyle = '#80502E'; x.beginPath(); x.rect(7.5, 19, 2, 3.2); x.fill(); x.stroke();
  for (const [top, bot, a, b, k] of [[10.8, 19.4, 3.2, 8.2, 5], [6, 13, 2, 6.3, 4], [2.2, 7.8, .15, 4.3, 3]]) {
    x.beginPath(); x.moveTo(8.5 - a, top); x.lineTo(8.5 - b, bot); for (let i = 0; i < k; i++) { const p = 8.5 - b + 2 * b * i / k, q = 2 * b / k; x.quadraticCurveTo(p + q / 2, bot + 1.1, p + q, bot); } x.lineTo(8.5 + a, top); x.closePath(); x.fillStyle = '#0F7A4E'; x.fill(); x.stroke();
    x.save(); x.strokeStyle = SNOW; x.lineWidth = .5; x.beginPath(); for (const [s, f, e] of [[-1, .3, .58], [1, .46, .84]]) { const px = u => 8.5 + s * (a + (b - a) * u - .55), py = u => top + (bot - top) * u; x.moveTo(px(f), py(f)); x.lineTo(px(e), py(e)); } x.stroke(); x.restore();
  }
  const half = y => Math.max(y > 11.8 ? 3.2 + (y - 10.8) / 8.6 * 5 : 0, y > 6.8 && y < 12.8 ? 2 + (y - 6) / 7 * 4.3 : 0, y > 3.4 && y < 7.6 ? .15 + (y - 2.2) / 5.6 * 4.15 : 0);
  const make = d => { const o = []; let row = 0; for (let y = 18.9; y > 3.7; y -= d * .9, row++) { const w = half(y) - .85; if (w < 0) continue; const l = []; for (let q = row % 2 ? d / 2 : 0; q <= w; q += d) { l.push([8.5 + q, y]); if (q) l.push([8.5 - q, y]); } o.push(...shuffle(l)); } return o; };
  let d = 2.2, at; while ((at = make(d)).length < Math.min(n, 190) && d > .8) d *= .95;
  tree = { cvs, x, top: null, at, n, r: Math.min(.8, d * .37), hung: 0, lit: false }; star(false);
}
const onTree = f => { if (!tree) return; f(tree.x); if (tree.top) f(tree.top); }; // the full picture for the end and the layer on the screen
function star(lit) { onTree(x => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .85 : 1.95; x.lineTo(8.5 + Math.cos(a) * r, 1.85 + Math.sin(a) * r); } x.closePath(); x.fillStyle = lit ? '#FFC21A' : SNOW; x.fill(); x.strokeStyle = INK; x.lineJoin = 'round'; x.lineWidth = .24; x.stroke(); }); }
function lightStar() { if (tree) { tree.lit = true; star(true); } }
const slotOf = i => tree.at[Math.min(tree.at.length - 1, Math.floor(i * tree.at.length / tree.n))];
function hang(i, c) {
  if (!tree) return; const [x, y] = slotOf(i), r = tree.r; tree.hung++;
  onTree(q => { q.beginPath(); q.arc(x, y, r, 0, TAU); q.fillStyle = E(c).hex; q.fill(); q.strokeStyle = INK; q.lineWidth = r * .24; q.stroke(); q.beginPath(); q.arc(x - r * .32, y - r * .34, r * .24, 0, TAU); q.fillStyle = 'rgba(255,255,255,.85)'; q.fill(); });
  if (!calm && !lite && tree.top && tr.animate) tr.animate([{ transform: 'rotate(1.1deg)' }, { transform: 'rotate(-.8deg)' }, { transform: 'rotate(.4deg)' }, { transform: 'none' }], 380);
}
/* The tree has a layer of its own. It is touched only when a decoration lands, so it costs nothing in between. */
const tr = $('tr'), base = () => crowd ? Math.max(23.6 * R, H * .53) : Math.max(25 * R, H * .575), treePlay = () => { const y = base() + R; return { x: 10.4 * R, y, h: Math.min(25 * R, y - 7.2 * R) }; }, treeEnd = () => ({ x: W - 12.6 * R, y: H - 2.6 * R, h: Math.min(28.5 * R, H - 17 * R) });
function seat(p) {
  const end = p === 'result', on = tree && (end || cur && lined() && ['starting', 'play', 'pause'].includes(p)); if (tree) tree.top = null; tr.style.display = on ? 'block' : 'none'; if (!on) return;
  const q = end ? treeEnd() : treePlay(), w = q.h * TW / TH; Object.assign(tr.style, { left: q.x - w / 2 + 'px', top: q.y - q.h * .985 + 'px', width: w + 'px', height: q.h + 'px' });
  tr.width = Math.round(w * D); tr.height = Math.round(q.h * D); const x = tr.getContext('2d'), u = tr.width / TW; x.imageSmoothingQuality = 'high'; x.drawImage(tree.cvs, 0, 0, tr.width, tr.height); x.setTransform(u, 0, 0, u, .2 * u, .3 * u); tree.top = x;
}
const treeAt = (i, { x, y, h }) => { const [q, z] = slotOf(i), u = h / TH; return [x - h * TW / TH / 2 + (q + .2) * u, y - h * .985 + (z + .3) * u]; };

/* ---------- one line ---------- */
/* The line is the melody itself: high notes are hills, low notes are valleys. */
function landscape(s) {
  const F = 20, n = Math.ceil((s.end + 8) * F), m = s.melody; let h = new Float32Array(n);
  if (m.length > 8) { let k = 0; for (let i = 0; i < n; i++) { const t = i / F; while (k + 1 < m.length && m[k + 1].t <= t) k++; h[i] = m[k].m; } }
  else for (let i = 0; i < n; i++) h[i] = Math.sin(i / F * 1.7) + .7 * Math.sin(i / F * 2.9 + 1);
  const r = Math.max(2, Math.round(F * 4.2 * R * view.travel / (W - 23 * R)));
  for (let p = 0; p < 2; p++) { const o = new Float32Array(n); let sum = 0; for (let i = -r; i < n; i++) { if (i + r < n) sum += h[i + r]; if (i - r - 1 >= 0) sum -= h[i - r - 1]; if (i >= 0) o[i] = sum / (Math.min(n - 1, i + r) - Math.max(0, i - r) + 1); } h = o; }
  let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const mid = (lo + hi) / 2, q = 2 / Math.max(.001, hi - lo); for (let i = 0; i < n; i++) h[i] = (h[i] - mid) * q;
  return h;
}
function place1() { // where things stand
  const lx = 27 * R, v = (W - lx + 4 * R) / view.travel; return { lx, v, y0: base(), s: clamp(view.gap * v * .82, 3 * R, 7.2 * R), t: 0, hum: 0, sour: 0, rise: soft((performance.now() - view.began) / 1100) };
}
function ground(P, x) {
  if (x <= P.lx) return P.y0;
  const e = soft((x - P.lx) / (15 * R)), q = (P.t + (x - P.lx) / P.v) * 20, h = view.land; let y = P.y0;
  if (h && q > 0) { const i = Math.floor(q), f = q - i, a = h[Math.min(h.length - 1, i)], b = h[Math.min(h.length - 1, i + 1)]; y -= R * e * P.rise * (1.4 + 3 * (a + (b - a) * f)); }
  return y + P.hum * Math.sin((x - P.lx) / (W - P.lx) * 12) + P.sour * Math.sin((x - P.lx) / (2.6 * R));
}
function shake(P, now) { if (calm) return; const a = now - view.hitAt, b = now - view.missAt; if (a < 700) P.hum = .32 * R * Math.exp(-a / 190) * Math.cos(a / 16); if (b < 1000) P.sour = .7 * R * Math.exp(-b / 260) * Math.sin(b / 21); }
function drawLine(P, from, now) {
  const a = now - view.hitAt; const step = Math.max(12, .8 * R); g.lineJoin = 'bevel'; g.lineCap = 'butt'; g.beginPath(); g.moveTo(from, ground(P, from)); g.lineTo(P.lx, P.y0); for (let x = P.lx + step; x <= W + step; x += step) g.lineTo(x, ground(P, x));
  if (!lite) { g.save(); g.translate(0, .5 * R); g.strokeStyle = SNOW; g.lineWidth = .9 * R; g.stroke(); g.restore(); } g.strokeStyle = a < 240 ? E(view.hitC).hex : INK; g.lineWidth = a < 240 ? .5 * R : .34 * R; g.stroke();
}
/* An emblem on its way. The legs turn with the distance, so nobody slides. */
function runner(c, x, y, s, o) {
  o = o || {}; const leg = s * .2, ph = o.still ? 0 : x * 5 / s, up = o.still ? 0 : Math.abs(Math.sin(ph)) * s * .045, p = emblem(c, o.ghost, s), w = p.w;
  g.save(); g.translate(x, y - (o.hop || 0)); if (o.rot) g.rotate(o.rot); if (o.a != null) g.globalAlpha = clamp(o.a, 0, 1);
  g.strokeStyle = INK; g.lineWidth = Math.max(1.6, s * .06); g.lineCap = g.lineJoin = 'round'; g.beginPath();
  for (let k = 0; k < 2; k++) { const q = ph + k * Math.PI, hip = (k ? .16 : -.16) * s, fx = o.still ? hip : hip * .45 + Math.sin(q) * s * .21, fy = o.still ? 0 : -Math.max(0, Math.cos(q)) * s * .13; g.moveTo(hip, -leg - up); g.lineTo(fx, fy - s * .03); g.lineTo(fx - s * .1, fy - s * .03); }
  g.stroke(); g.drawImage(p, -w / 2, -leg - up - s / 2 - w / 2, w, w); g.restore();
}
function gate(x, y, s, now) { // the box everyone runs into
  const w = s * 1.17, cy = y - s * .7, a = Math.max(0, 1 - (now - view.hitAt) / 340), b = w * (1 + a * .08); g.strokeStyle = INK; g.lineCap = 'round';
  g.lineWidth = .3 * R; g.beginPath(); g.moveTo(x - w * .37, cy + w / 2); g.lineTo(x - w * .37, y); g.moveTo(x + w * .37, cy + w / 2); g.lineTo(x + w * .37, y); g.stroke();
  g.beginPath(); g.roundRect(x - b / 2, cy - b / 2, b, b, b * .16); g.fillStyle = SNOW; g.fill(); if (a) { g.globalAlpha = a * .8; g.fillStyle = E(view.hitC).hex; g.fill(); g.globalAlpha = 1; } g.stroke();
}
const mates = c => [line[c]], here = p => online(p) && !skip.has(p);
/* the best way to seat n emblems with their names in a box: as large as possible, the name below or beside */
const seats = {};
function grid(n, w, h, top, beside) {
  const key = [n, w, h, top, beside].join(); if (seats.key === key) return seats.v; let best = null;
  for (const side of beside ? [false, true] : [false]) for (let r = 1; r <= Math.min(n, 14); r++) {
    const q = Math.ceil(n / r), cw = w / q, ch = h / r;
    for (let s = top; s > .8 * R; s -= .1 * R) { const px = side ? clamp(s * .55, .9 * R, 1.6 * R) : clamp(s * .34, .95 * R, 2 * R);
      if (side ? s * 1.2 > ch || s + .4 * R + px * 5 > cw : s * 1.28 + px * 1.45 > ch || Math.max(s * 1.25, px * 5.2) > cw) continue;
      if (!best || s > best.s + .01) best = { q, r, cw, ch, s, px, side }; break; }
  }
  best = best || { q: 14, r: Math.ceil(n / 14), cw: w / 14, ch: h / Math.ceil(n / 14), s: 1.2 * R, px: .8 * R, side: false };
  best.at = i => { const row = Math.floor(i / best.q), m = row === best.r - 1 ? n - row * best.q : best.q; return [W / 2 + (i % best.q - (m - 1) / 2) * best.cw, row]; };
  seats.key = key; return seats.v = best;
}
/* Everyone together, before the song: rows of people on their lines. A tap wakes the own emblem up. */
const crowdRows = () => { const top = 9.4 * R, f = grid(view.k, W - 6 * R, H - top - 5.6 * R, 6.4 * R); return { f, y: r => top + f.ch * r + (f.ch - f.s * 1.28 - f.px * 1.45) / 2 + f.s * 1.24 }; };
function drawCrowd(now) {
  const { f, y } = crowdRows(), last = Array(f.r).fill(9e9); view.lanes.forEach((l, c) => { const r = f.at(c)[1]; last[r] = Math.min(last[r], now - l.hit); });
  for (let r = 0; r < f.r; r++) string(-10, W + 10, y(r), INK, last[r], 9e9, Math.max(.16 * R, f.s * .05), f.s * .07);
  for (let c = 0; c < view.k; c++) {
    const [x, r] = f.at(c), p = line[c], up = ready.has(p), a = now - view.lanes[c].hit;
    runner(cur.em[c], x, y(r), f.s, { still: true, ghost: !up, a: up ? 1 : .8, hop: a < 380 && !calm ? Math.sin(a / 380 * Math.PI) * f.s * .3 : 0, rot: a < 380 && !calm ? Math.sin(a / 380 * TAU) * .12 : 0 });
    put(word(nameOf(p), f.px, f.cw - .4 * R), x, y(r) + f.px * .95, !online(p) ? .4 : up ? 1 : .72);
  }
}
/* the same people below the line while the song plays: whoever is next steps forward, whoever hits it jumps */
function drawRoster(P, now) {
  const top = P.y0 + 3.7 * R, f = grid(view.k, W - 5 * R, H - top - 4.4 * R, 3.8 * R, true), next = notes.find(n => n.s === 'due' && n.t > P.t - .06);
  for (let c = 0; c < view.k; c++) {
    const l = view.lanes[c], p = line[c], [x, r] = f.at(c), a = now - l.hit, b = now - l.slack, on = here(p) ? 1 : .3, y = top + f.ch * (r + .5); l.lift += ((next && next.c === c ? 1 : 0) - l.lift) * .3;
    const hop = l.lift * .12 * f.s + (a < 340 && !calm ? Math.sin(a / 340 * Math.PI) * f.s * .34 : 0), o = { base: f.s, rot: b < 700 && !calm ? Math.sin(b / 45) * .2 * (1 - b / 700) : 0, a: on }, w = word(nameOf(p), f.px, f.side ? f.cw - f.s - .9 * R : f.cw - .4 * R);
    if (f.side) { const x0 = x - f.cw / 2 + .3 * R; tile(cur.em[c], x0 + f.s / 2, y - hop, f.s * (1 + l.lift * .14), o); put(w, x0 + f.s + .4 * R + w.w / 2, y, on); }
    else { const y1 = y - f.px * .72; tile(cur.em[c], x, y1 - hop, f.s * (1 + l.lift * .14), o); put(w, x, y1 + f.s / 2 + f.px * .85, on); }
  }
}
function names(m, x, y, px, max, wait) { m.slice(0, 5).forEach((p, i) => put(word(nameOf(p), px, max), x, y + i * px * 1.18, skip.has(p) || !online(p) || wait && !ready.has(p) ? .45 : 1)); }
/* before the song: everybody lines up on the line and wakes up with the first tap */
function drawLineup(now) {
  const k = view.k, cw = Math.min(13 * R, (W - 8 * R) / k), s = Math.min(6.6 * R, cw * .66), P = place1(), y = P.y0 + 1.5 * R; P.lx = 0; P.y0 = y; let last = 9e9; view.lanes.forEach(l => { last = Math.min(last, now - l.hit); });
  string(-10, W + 10, y, INK, last, 9e9, .34 * R, .5 * R); put(word('One line for everyone. Tap your phone when your emblem fills the box.', 1.9 * R, W - 12 * R), W / 2, y - 14.6 * R);
  for (let c = 0; c < k; c++) {
    const m = mates(c), up = m.some(p => ready.has(p)), a = now - view.lanes[c].hit, x = W / 2 + (c - (k - 1) / 2) * cw;
    runner(cur.em[c], x, y, s, { still: true, ghost: !up, a: up ? 1 : .75, hop: a < 380 && !calm ? Math.sin(a / 380 * Math.PI) * 2.4 * R : up && !calm ? Math.max(0, Math.sin(now / 260 + c * 1.3)) * .22 * R : 0, rot: a < 380 && !calm ? Math.sin(a / 380 * TAU) * .12 : 0 });
    names(m, x, y + (m.length > 1 ? 2.1 : 2.6) * R, m.length > 1 ? 1.5 * R : 2.1 * R, cw - .8 * R, true);
  }
}
/* who is who, below the line: the emblem that comes next steps forward */
function drawCast(P, now) {
  const k = view.k, cw = Math.min(14 * R, (W - 6 * R) / k), next = notes.find(n => n.s === 'due' && n.t > P.t - .06), y = P.y0 + 7.2 * R;
  for (let c = 0; c < k; c++) {
    const l = view.lanes[c], m = mates(c), many = m.length > 1, x = W / 2 + (c - (k - 1) / 2) * cw, a = now - l.hit, b = now - l.slack, s = (many ? 3 : 3.9) * R; l.lift += ((next && next.c === c ? 1 : 0) - l.lift) * .22;
    tile(cur.em[c], x, y - (many ? .7 * R : 0) - l.lift * .7 * R - (a < 340 && !calm ? Math.sin(a / 340 * Math.PI) * 1.3 * R : 0), s * (1 + l.lift * .16), { base: s, rot: b < 700 && !calm ? Math.sin(b / 45) * .16 * (1 - b / 700) : 0, a: m.every(p => skip.has(p) || !online(p)) ? .35 : 1 });
    names(m, x, y + (many ? 2 : 3.7) * R, many ? 1.3 * R : 1.8 * R, cw - .7 * R);
  }
}
function drawOne(now) {
  if (phase === 'ready') return crowd ? drawCrowd(now) : drawLineup(now);
  const P = place1(), on = phase === 'play' || phase === 'pause', age = now - view.began, spot = treePlay(); P.t = on ? drawTime() : 0; shake(P, now);
  if (!lite) snow(now, 20); drawLine(P, spot.x + 1.2 * R, now); gate(P.lx, P.y0, P.s, now);
  /* the line-up runs off, then the song begins */
  if (age < 1100 && crowd) { const { f, y } = crowdRows(), u = age / 1100; g.globalAlpha = 1; for (let c = 0; c < view.k; c++) { const [x, r] = f.at(c); runner(cur.em[c], x - u * u * W, y(r), f.s, { a: 1 - u * 1.3 }); } }
  else if (age < 1100) { const k = view.k, cw = Math.min(13 * R, (W - 8 * R) / k), s = Math.min(6.6 * R, cw * .66), u = age / 1100; for (let c = 0; c < k; c++) { const x = W / 2 + (c - (k - 1) / 2) * cw - u * u * W; if (x > 14 * R) runner(cur.em[c], x, ground(P, x), s, { a: 2 - 2 * u }); } }
  if (on) {
    const roomy = P.s > 5.4 * R, tag = view.gap * P.v; // names above the runners; close together they take turns in two heights
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i], dt = n.t - P.t; if (dt > view.travel + .3 || n.s === 'void' || n.gone) continue;
      if (n.s === 'miss') { // it stumbles and falls into the snow
        if (n.px == null) { n.gone = true; continue; } if (!n.fell) { n.fell = true; view.missAt = now; burst(n.px, n.py, [SNOW, '#FFFFFF', FROST], 9, 7 * R, 26 * R); }
        const u = (now - n.at) / 850; if (u >= 1) { n.gone = true; continue; } tile(cur.em[n.c], n.px - 1.5 * R * u, n.py - P.s * .7 - 4 * R * u + 15 * R * u * u, P.s * (1 - u * .25), { base: P.s, rot: calm ? 0 : -u * 2.6, a: 1 - u * u }); continue;
      }
      if (n.s === 'hit' && dt <= 0) { // on the beat: through the box and up into the tree
        n.gone = true; const x = n.px == null ? P.lx : n.px; view.hitAt = now; view.hitC = cur.em[n.c]; flying.push({ i: n.i, c: cur.em[n.c], x, y: P.y0 - P.s * .7, at: now }); burst(P.lx, P.y0 - P.s * .7, [E(cur.em[n.c]).hex, '#FFC21A', '#FFFFFF'], 10, 13 * R, 22 * R); continue;
      }
      const late = -dt, x = dt >= 0 ? P.lx + dt * P.v : P.lx - 5.5 * R * (1 - Math.exp(-late * P.v / (5.5 * R))), y = ground(P, x), rot = calm || lite || dt < 0 ? 0 : Math.atan((ground(P, x + 6) - ground(P, x - 6)) / 12) * .75;
      n.px = x; n.py = y; runner(cur.em[n.c], x, y, P.s, { rot, a: late > .15 ? 1 - (late - .15) / (cur.win + .9) * .75 : 1 });
      if (dt > 0) { if (roomy) put(word(nameOf(line[n.c]), 1.35 * R, P.s * 1.2), x, y - P.s * 1.38, soft(dt / .5)); else put(word(nameOf(line[n.c]), 1.25 * R, tag * 1.9), x, y - P.s * 1.24 - (n.i % 2 ? 2.1 : .75) * R, soft(dt / .4)); }
    }
    for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i], u = (now - f.at) / 520, [x, y] = treeAt(f.i, spot); if (u >= 1) { hang(f.i, f.c); flying.splice(i, 1); continue; } const e = u * (2 - u), r = P.s * .5 * (1 - e) + tree.r * spot.h / TH * e; g.beginPath(); g.arc(f.x + (x - f.x) * e, f.y + (y - f.y) * e - Math.sin(u * Math.PI) * 4.5 * R, r, 0, TAU); g.fillStyle = E(f.c).hex; g.fill(); g.lineWidth = Math.min(.2 * R, r * .2); g.strokeStyle = INK; g.stroke(); }
    if (streak >= 5 && !dead) put(word(streak >= goal() * .66 && lives < full ? `${streak} in a row, ${goal() - streak} more for a light` : `${streak} in a row`, 1.5 * R, 30 * R), P.lx, P.y0 + (crowd ? 2 : 2.4) * R);
    g.fillStyle = FROST; g.fillRect(0, H - .5 * R, W, .5 * R); g.fillStyle = INK; g.fillRect(0, H - .5 * R, W * clamp(P.t / song.end, 0, 1), .5 * R);
  }
  if (crowd) drawRoster(P, now); else drawCast(P, now); drawBits(now);
}
/* The people who wait can send small greetings from their phones. They stay in a strip of their own, at most five at a time. */
const cheers = [], cheered = {};
function cheer(p, i) { const now = performance.now(), free = [0, 1, 2, 3, 4].filter(q => !cheers.some(h => h.q === q)); if (!(i >= 0 && i < 8) || !person(p) || now - (cheered[p] || -9e9) < 700) return; cheered[p] = now; stat(p).cheer++; if (free.length) cheers.push({ c: i, n: nameOf(p), q: free[Math.floor(Math.random() * free.length)], at: now }); }
const charm = i => pic('h' + i, 2.6 * R, 2.6 * R, x => { const f = icon(x, i, 2.1 * R); x.lineJoin = 'round'; x.lineWidth = E(i).view[2] * .15; x.strokeStyle = INK; x.stroke(f); x.fillStyle = E(i).hex; x.fill(f); });
function drawCheers(now) {
  for (let i = cheers.length - 1; i >= 0; i--) {
    const h = cheers[i], u = (now - h.at) / 1700; if (u >= 1) { cheers.splice(i, 1); continue; }
    const x = (5.5 + h.q * 12.4) * R, y = H - (phase === 'ready' ? 7.6 : 2.3) * R - soft(u) * 2.6 * R, a = u < .1 ? u * 10 : 1 - soft((u - .6) / .4), w = word(h.n, 1.35 * R, 8.6 * R), k = calm ? 1 : 1 + Math.sin(clamp(u * 5, 0, 1) * Math.PI) * .35, p = charm(h.c);
    g.globalAlpha = a; g.drawImage(p, x - p.w * k / 2, y - p.h * k / 2, p.w * k, p.h * k); g.globalAlpha = 1; put(w, x + 1.6 * R + w.w / 2, y, a);
  }
}

/* ---------- a line for each player (the first look of the game, still in Settings) ---------- */
function drawLanes(now) {
  const k = view.k, top = 8.2 * R, bot = H - 6 * R, lh = (bot - top) / k, s = Math.min(lh * .7, 5.6 * R), lx = 23 * R + s / 2, x1 = W + 10;
  const t = phase === 'play' || phase === 'pause' ? drawTime() : -99, v = (W - lx + s) / view.travel;
  if (phase === 'play' || phase === 'pause') { g.fillStyle = FROST; g.fillRect(0, H - .5 * R, W, .5 * R); g.fillStyle = INK; g.fillRect(0, H - .5 * R, W * clamp(t / song.end, 0, 1), .5 * R); }
  for (let c = 0; c < k; c++) {
    const y = top + lh * (c + .5), l = view.lanes[c], ha = now - l.hit, sa = now - l.slack;
    string(lx + s / 2, x1, y, ha < 700 ? E(cur.em[c]).hex : sa < 900 ? FROST : INK, ha, sa, ha < 700 ? .42 * R : .17 * R);
    const m = mates(c), wait = phase === 'ready' && !m.every(p => ready.has(p) || !online(p));
    const group = m.length > 1, fs = group ? Math.min(1.5 * R, lh * (m.length > 2 ? .37 : .44)) : Math.min(2.1 * R, lh * .5);
    const lines = []; if (group) for (let i = 0; i < m.length; i += 2) lines.push(m.slice(i, i + 2)); else lines.push(m);
    lines.forEach((ln, i) => { const w = word(ln.map(nameOf).join(', '), fs, 18.5 * R); put(w, 22 * R - w.w / 2, y + (i - (lines.length - 1) / 2) * fs * 1.2, ln.every(p => skip.has(p) || !online(p)) || wait ? .5 : 1); });
    tile(cur.em[c], lx, y, s, { ghost: !(phase === 'ready' && !wait) });
  }
  if (phase !== 'play' && phase !== 'pause') return;
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i], y = top + lh * (n.c + .5), x = lx + (n.t - t) * v;
    if (n.t - t > view.travel + 1 || n.s === 'void') continue;
    if (n.s === 'due') { const late = t - n.t; tile(cur.em[n.c], Math.max(lx, x), y, late > 0 ? s * Math.max(.5, 1 - Math.max(0, late - cur.win) * .7) : s, { base: s }); }
    else if (n.s === 'hit') { if (!n.gone) { n.gone = true; hang(n.i, cur.em[n.c]); } const a = (now - n.at) / 320; if (a < 1) tile(cur.em[n.c], lx, y, s * (1 + a * .55), { base: s, a: 1 - a }); }
    else { const a = (now - n.at) / 800; if (a < 1) tile(cur.em[n.c], Math.max(lx, n.early ? x : lx), y + a * a * 7 * R, s * (.9 - a * .3), { base: s, rot: calm ? 0 : a * 1.3, a: 1 - a }); }
  }
}

function drawRec(now) { // squares already tapped drift away to the left
  const y = 20 * R, x0 = W * .72, t = Sound.time(); string(-10, W + 10, y, INK, now - view.lanes[0].hit, 9e9, .2 * R); tile(0, x0, y, 5.2 * R, { ghost: true });
  if (Own.recording()) Own.marks().forEach(m => { const x = x0 - (t - m) * 9 * R; if (x > -4 * R) tile(0, x, y, 4 * R); });
}
function drawSync(now) { // the same box and the same runners as in the game
  const y = 19.3 * R, s = 5 * R, lx = 14 * R, t = drawTime(), v = (W - lx + s) / TRAVEL, ha = now - view.lanes[0].hit; view.hitAt = view.lanes[0].hit; view.hitC = 2;
  string(4 * R, W + 10, y, INK, ha, 9e9, .3 * R); gate(lx, y, s, now);
  for (let n = Math.floor(t / PERIOD) + Math.ceil(TRAVEL / PERIOD) + 1; n >= Math.max(1, Math.ceil(t / PERIOD - .25)); n--) { const d = n * PERIOD - t; runner(7, lx + d * v, y, s, { a: d < 0 ? 1 + d / .3 : 1 }); }
}
function drawResult(now) {
  const a = now - view.fin.t, y = 11.2 * R, win = view.fin.win; if (win) snow(now, lite ? 16 : 46);
  if (win) string(4 * R, W - 4 * R, y, '#B80F35', a % 2600, 9e9, .35 * R, 1.1 * R); else { g.strokeStyle = INK; g.lineWidth = .3 * R; g.beginPath(); g.moveTo(4 * R, y - .6 * R); g.quadraticCurveTo(W / 2, y + 2.2 * R, W - 4 * R, y - .6 * R); g.stroke(); }
  if (!tree || calm || lite || a < 700) return; const spot = treeEnd();
  for (let i = 0; i < 6; i++) { const q = now / 900 + i * .37, k = Math.floor(q), f = q - k, n = (k * 7919 + i * 104729) % tree.n, [sx, sy] = treeAt(n, spot); if (!notes[n] || notes[n].s !== 'hit') continue; const r = Math.sin(f * Math.PI) * .95 * R; g.fillStyle = '#fff'; g.beginPath(); for (let j = 0; j < 8; j++) { const z = j * Math.PI / 4, w = j % 2 ? r * .22 : r; g.lineTo(sx + Math.cos(z) * w, sy + Math.sin(z) * w); } g.fill(); }
}
/* If the computer cannot keep up, the effects go. If that changes nothing, the screen itself is slow and they come back. */
const pulse = { avg: 16, last: 0, at: 0, step: 0, was: 0, cost: 0 };
function watchSpeed(now) {
  const dt = now - pulse.last; pulse.last = now; if (dt > 250 || dt <= 0) return; pulse.avg += (dt - pulse.avg) * Math.min(.05, dt / 1200); if (pulse.step === 3 || now < 4000) return;
  const slow = pulse.avg > 22, wait = now - pulse.at;
  if (pulse.step === 0) { if (slow) { pulse.step = 1; pulse.at = now; } }
  else if (pulse.step === 1) { if (!slow) pulse.step = 0; else if (wait > 1500) { pulse.step = 2; pulse.at = now; pulse.was = pulse.avg; lite = true; size(); } }
  else if (wait > 5000) { pulse.step = 3; if (pulse.avg > pulse.was * .93) { lite = false; size(); } }
}
addEventListener('resize', size); size(); if (document.fonts) { document.fonts.ready.then(size); document.fonts.addEventListener('loadingdone', () => stock.clear()); }
function frame() {
  requestAnimationFrame(frame); tick(); const now = performance.now(); watchSpeed(now); g.clearRect(0, 0, W, H);
  if (phase === 'lobby') { snow(now, lite ? 16 : 46); string(4 * R, W - 4 * R, 11.2 * R, INK, now - title.t < 900 ? now - title.t : 9e9, 9e9, .3 * R, 1.6 * R); }
  if (phase === 'sync') drawSync(now);
  if (phase === 'awards') { snow(now, lite ? 16 : 46); string(-10, W + 10, 11.2 * R, INK, (now - 300) % 3200, 9e9, .3 * R, .5 * R); }
  if (phase === 'rec') drawRec(now);
  if (phase === 'result' && view.fin) drawResult(now);
  if (cur && ['ready', 'starting', 'play', 'pause'].includes(phase)) {
    if (lined()) drawOne(now); else drawLanes(now); garland(now); drawCheers(now);
    let cue = ''; if (resumeAt) cue = Math.max(1, Math.ceil((resumeAt - now) / 1000));
    else if (phase === 'play' && notes[0]) { const left = Math.ceil((notes[0].t - drawTime()) / Math.max(.6, song.beat)); if (left > 0 && left <= 4 && !cur.from) cue = left; }
    if ($('cue').textContent !== String(cue)) { $('cue').textContent = cue; $('cue').className = lined() ? 'over' : ''; if (lined()) { const P = place1(); $('cue').style.top = P.y0 - P.s * 1.3 - 6.6 * R + 'px'; } else $('cue').style.top = ''; }
  }
  pulse.cost += (performance.now() - now - pulse.cost) * .03;
}

/* ---------- pages ---------- */
/* a long list becomes smaller until it ends above the given line */
function shrink(el, size, bottom) { for (let i = 0; i < 24; i++, size *= .955) { el.style.fontSize = size + 'rem'; if (el.getBoundingClientRect().bottom <= bottom || size < .36) break; } }
function paint() {
  const e = everyone(), ids = Object.keys(e).sort((a, b) => (e[a].j || 0) - (e[b].j || 0));
  if (phase === 'lobby') {
    const n = ids.filter(online).length; $('mk').disabled = $('all0').disabled = !n; $('count').textContent = ids.length ? (n === 1 ? '1 player is in' : n + ' players are in') : 'Scan the code with your phone camera to join';
    $('people').classList.toggle('many', ids.length > 12);
$('people').replaceChildren(...ids.map(p => { const b = document.createElement('span'); b.className = 'tag' + (e[p].on ? '' : ' off'); if (em[p] != null) b.append(badge(em[p])); b.append(e[p].n, cross(p)); return b; }));
    shrink($('people'), 1, $('mk').getBoundingClientRect().top - .7 * R);
  }
  if (phase === 'sync') paintSync();
  Own.paint(); $('nobots').style.display = Object.keys(bots).length ? '' : 'none';
  if (phase === 'board') {
    const played = teams.filter(t => t.score != null), top = Math.max(0, ...played.map(t => t.score)), next = teams.findIndex(t => t.score == null), done = next < 0;
    const champs = teams.map((t, i) => t.score === top ? i + 1 : 0).filter(Boolean);
    $('bh').textContent = done ? (teams.length === 1 ? `${top}% in tune` : champs.length > 1 ? `Teams ${champs.join(' and ')} share the win` : `Team ${champs[0]} is most in tune`) : played.length ? `Team ${next + 1}, you’re up` : 'Find your team';
    const small = teams.length > 4; $('teams').className = small ? 'small' : ''; $('teams').style.gridTemplateColumns = `repeat(${teams.length < 5 ? 4 : teams.length < 8 ? teams.length : Math.ceil(teams.length / 2)}, 1fr)`; $('teams').style.fontSize = '';
    $('teams').replaceChildren(...teams.map((t, i) => {
      const d = document.createElement('div'); d.className = 'team' + (done && t.score === top ? ' best' : '');
      const h = document.createElement('h2'); h.textContent = 'Team ' + (i + 1); d.append(h);
      if (t.score != null) { const b = document.createElement('div'); b.className = 'big'; b.textContent = t.score + '%'; d.append(b); const m = t.m.reduce((x, p) => x + ((t.miss || {})[p] || 0), 0), k = document.createElement('div'); k.className = 'sum'; k.textContent = G.count(m, 'mistake', 'mistakes') + (t.speed > 1 ? ` at ${pct(t.speed)}` : ''); d.append(k); }
      const u = document.createElement('ul'); t.m.forEach(p => { const l = document.createElement('li'), w = document.createElement('span'); w.className = 'n'; w.textContent = nameOf(p); if (em[p] != null) l.append(badge(em[p])); l.append(w, cross(p)); if (t.miss && t.miss[p] != null) { const c = document.createElement('span'); c.className = 'c'; c.textContent = t.miss[p]; c.title = G.count(t.miss[p], 'mistake', 'mistakes'); l.append(c); } if (!online(p)) l.className = 'off'; u.append(l); }); d.append(u);
      const b = document.createElement('button'); b.textContent = t.score == null ? 'Play' : 'Play again'; if (i === next) { b.className = 'main'; b.id = 'nextteam'; } b.onclick = () => prepare(i); d.append(b); return d;
    }));
    $('all').style.display = ids.filter(online).length > 1 ? '' : 'none'; $('all').className = done ? 'main' : ''; $('toawards').style.display = teams.some(t => t.score != null) ? '' : 'none';
    if (small) shrink($('teams'), Math.min(1.35, 6.6 / Math.min(teams.length, Math.max(5, Math.ceil(teams.length / 2)))), $('all').getBoundingClientRect().top - .8 * R);
  }
  if (cur && ['ready', 'starting', 'play', 'pause'].includes(phase)) {
    const m = Object.keys(cur.assign), r = m.filter(p => ready.has(p)).length;
    $('ptitle').textContent = (cur.team === 'all' ? 'Everyone' : 'Team ' + (cur.team + 1)) + (phase === 'ready' ? (r < m.length ? `: tap your phone to check in, ${r} of ${m.length}` : ': all ready') : performance.now() < noteT ? `: ${goal()} in a row, one light is back` : song ? `, ${song.title}, ${pct(set.speed)}` : '');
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
  dress(); if (teams.length) { place(); if (!teams.length && phase === 'board') { go('lobby'); publish(); } } paint();
}

$('mk').onclick = () => { makeTeams(); go('board'); publish(); };
$('shuffle').onclick = () => { if (teams.some(t => t.score != null) && !confirm('Shuffling clears the results so far. Continue?')) return; clearStats(); makeTeams(); paint(); publish(); };
$('tolobby').onclick = () => { if (teams.some(t => t.score != null) && !confirm('Going back clears the teams and results. Continue?')) return; clearStats(); teams = []; go('lobby'); publish(); };
$('all').onclick = () => prepare('all'); $('all0').onclick = () => { makeTeams(); go('board'); prepare('all'); }; $('toawards').onclick = showAwards; $('awback').onclick = () => { go('board'); place(); paint(); publish(); }; $('start').onclick = start; $('pause').onclick = () => halt([]); $('resume').onclick = resume;
$('back').onclick = () => { cur = null; go('board'); publish(); }; $('endround').onclick = () => finish(false, true);
$('rteams').onclick = () => { cur = null; go('board'); place(); paint(); publish(); }; $('again').onclick = () => prepare(cur.team);
const dlg = $('dlg'); document.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { chosen(); dlg.showModal(); });
$('done').onclick = () => dlg.close(); $('sydone').onclick = endSync; document.querySelectorAll('[data-sync]').forEach(b => b.onclick = startSync);
$('nobots').onclick = () => { drop(Object.keys(bots)); $('bots').textContent = 'Add 4 test players'; };
$('bots').onclick = () => { const n = ['Aru', 'Timur', 'Әлия', 'Marat', 'Dana', 'Yerlan', 'Olga', 'Sanzhar']; for (let i = 0; i < 4; i++) { const k = Object.keys(bots).length; bots['bot' + G.id(4)] = { n: n[k % 8] + (k > 7 ? ' ' + (1 + Math.floor(k / 8)) : ''), on: true, j: net.now() + k }; } dress(); if (phase === 'board') place(); paint(); $('bots').textContent = `Add 4 more (${Object.keys(bots).length})`; };
$('newroom').onclick = () => { if (!confirm('Everyone will have to scan a new code. Continue?')) return; L.set(net.ref(`rooms/${room}`), null).catch(() => {}).then(() => { G.store.set('wit2_room', ''); location.reload(); }); };
addEventListener('pointerdown', () => Sound.unlock()); addEventListener('keydown', e => {
  if (dlg.open || e.repeat) return; Sound.unlock(); if (e.key !== ' ' || phase !== 'rec' && /^(BUTTON|SELECT|INPUT)$/.test(e.target.tagName)) return; e.preventDefault();
  if (phase === 'rec') Own.space(); else if (phase === 'lobby') $('mk').click(); else if (phase === 'board' && $('nextteam')) $('nextteam').click(); else if (phase === 'sync') endSync(); else if (phase === 'ready') start(); else if (phase === 'play') halt([]); else if (phase === 'pause') resume(); else if (phase === 'result') $('rteams').click(); else if (phase === 'awards') $('awback').click();
});
$('full').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
/* keep the laptop awake during the party */
let lock = null; const awake = async () => { try { if ('wakeLock' in navigator && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch (e) {} };
addEventListener('pointerdown', awake); document.addEventListener('visibilitychange', awake); awake();
requestAnimationFrame(frame); go('lobby'); open(); if (!window.EMBLEMS) warn('The file emblems.js is missing. Upload all files from the zip to the repository.');
window.__t = { get s() { return { pulse: Object.assign({ lite, D }, pulse), hung: tree && tree.hung, cheers: cheers.length, off: net.now() - Date.now(), at: ctxTime(), phase, lives, full, em, room, notes, cur, teams, players, taps, song, streak, set, t: cur && phase === 'play' ? judgeTime() : null }; } };
})();
