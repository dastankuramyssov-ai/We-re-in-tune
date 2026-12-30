/* We're in tune: everything the big screen and the phones have in common. */
(function () {
  'use strict';
  const COLORS = [
    { name: 'Red', what: 'star',    hex: '#E0243A', ink: '#FFFFFF', icon: 'M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7.1L12 17.7l-6.3 3.5L7 14.1 1.8 9.2l7.1-.9z' },
    { name: 'Blue', what: 'snowflake',   hex: '#1F6FE5', ink: '#FFFFFF', icon: 'M10.9 1.4L13.1 1.4L13.1 12.0L10.9 12.0zM12.0 6.8L15.6 3.4L16.9 4.9L12.0 9.4zM12.0 9.4L7.1 4.9L8.4 3.4L12.0 6.8zM20.6 5.7L21.7 7.7L12.6 13.0L11.4 11.0zM16.5 9.4L21.2 10.8L20.6 12.7L14.3 10.7zM14.3 10.7L15.7 4.2L17.6 4.6L16.5 9.4zM21.7 16.3L20.6 18.3L11.4 13.0L12.6 11.0zM16.5 14.6L17.6 19.4L15.7 19.8L14.3 13.3zM14.3 13.3L20.6 11.3L21.2 13.2L16.5 14.6zM13.1 22.6L10.9 22.6L10.9 12.0L13.1 12.0zM12.0 17.2L8.4 20.6L7.1 19.1L12.0 14.6zM12.0 14.6L16.9 19.1L15.6 20.6L12.0 17.2zM3.4 18.3L2.3 16.3L11.4 11.0L12.6 13.0zM7.5 14.6L2.8 13.2L3.4 11.3L9.7 13.3zM9.7 13.3L8.3 19.8L6.4 19.4L7.5 14.6zM2.3 7.7L3.4 5.7L12.6 11.0L11.4 13.0zM7.5 9.4L6.4 4.6L8.3 4.2L9.7 10.7zM9.7 10.7L3.4 12.7L2.8 10.8L7.5 9.4z' },
    { name: 'Yellow', what: 'bell', hex: '#FFC21A', ink: '#16243F', icon: 'M12 1.800a1.700 1.700 0 0 1 1.700 1.700v.5c3 .8 4.900 3.300 4.900 6.500v4.200l2.300 2.900v1.200H3.100v-1.200l2.300-2.900v-4.200c0-3.200 1.900-5.700 4.900-6.500v-.5A1.700 1.700 0 0 1 12 1.800zM9.300 20h5.400a2.700 2.700 0 0 1-5.400 0z' },
    { name: 'Green', what: 'fir tree',  hex: '#0F9457', ink: '#FFFFFF', icon: 'M12 1.500l5.200 6.500h-2.700l4.300 5.300h-3l4.700 5.700h-6.900v3.500h-3.200V19H3.500l4.700-5.700h-3L9.500 8H6.800z' },
    { name: 'Purple', what: 'moon', hex: '#7A3BD1', ink: '#FFFFFF', icon: 'M20.500 15.200A9.500 9.500 0 1 1 9.300 2.700a8 8 0 0 0 11.200 12.500z' },
    { name: 'Orange', what: 'mandarin', hex: '#FF7A1A', ink: '#16243F', icon: 'M12 7.200c5.200 0 8.800 3 8.800 7.300S17 22.300 12 22.300s-8.800-3.500-8.800-7.800S6.800 7.200 12 7.200zM12.600 6.200c.2-3 2.600-4.700 6.300-4.500-.2 3-2.600 4.700-6.300 4.500z' },
    { name: 'Pink', what: 'heart',   hex: '#FF8CC6', ink: '#16243F', icon: 'M12 21.300S2 15.300 2 8.600C2 5.400 4.400 3.200 7.200 3.200c2 0 3.800 1.100 4.800 2.900 1-1.800 2.800-2.900 4.800-2.900C19.600 3.200 22 5.400 22 8.600c0 6.700-10 12.700-10 12.700z' },
    { name: 'Black', what: 'note',  hex: '#16181D', ink: '#FFFFFF', icon: 'M8.200 4.300L20 1.800v14.400a3.500 3 0 1 1-2.500-2.900V7.200l-6.800 1.500v10a3.500 3 0 1 1-2.500-2.900z' }
  ];

  /* ---------- emblems: the 8 above and 72 more from emblems.js ---------- */
  const PAL = window.PALETTE || {}, names = Object.keys(PAL);
  const EMB = COLORS.map(c => ({ what: c.what, color: c.name.toLowerCase(), hex: c.hex, ink: c.ink, icon: c.icon }))
    .concat((window.EMBLEMS || []).map(([what, color, icon]) => ({ what, color, hex: PAL[color][0], ink: PAL[color][1], icon })));
  EMB.forEach((e, i) => { e.view = (window.EMBLEM_VIEWS || [])[i] || (i < 8 ? [0, 0, 24] : [0, 0, 256]); }); // corner and side of the square around the symbol
  const more = {};
  /* More players than emblems: the same shapes come back in another color, with the color in the name. */
  function emb(id) {
    if (id < EMB.length || !names.length) return EMB[id % EMB.length] || EMB[0];
    if (!more[id]) { const e = EMB[id % EMB.length], c = names[(names.indexOf(e.color) + 7 * Math.floor(id / EMB.length)) % names.length]; more[id] = Object.assign({}, e, { color: c, hex: PAL[c][0], ink: PAL[c][1], what: c + ' ' + e.what }); }
    return more[id];
  }

  /* Songs are written as note:beats. Old melodies, own arrangement, played by the browser. */
  const P = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const midi = s => { const m = /^([A-G]#?)(\d)$/.exec(s); return 12 * (+m[2] + 1) + P[m[1]]; };

  const JB_VERSE = 'G4:1 E5:1 D5:1 C5:1 | G4:3 G4:.5 G4:.5 | G4:1 E5:1 D5:1 C5:1 | A4:4 | A4:1 F5:1 E5:1 D5:1 | B4:4 | G5:1 G5:1 F5:1 D5:1 | E5:4 | ' +
    'G4:1 E5:1 D5:1 C5:1 | G4:4 | G4:1 E5:1 D5:1 C5:1 | A4:3 A4:1 | A4:1 F5:1 E5:1 D5:1 | G5:1 G5:1 G5:1 G5:1 | A5:1 G5:1 F5:1 D5:1 | C5:2 G5:2';
  const JB_CHORUS = 'E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 | ' +
    'E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | G5:1 G5:1 F5:1 D5:1 | C5:4';
  const WW_A = 'C5:1 C5:.5 D5:.5 C5:.5 B4:.5 | A4:1 A4:1 A4:1 | D5:1 D5:.5 E5:.5 D5:.5 C5:.5 | B4:1 G4:1 G4:1 | E5:1 E5:.5 F5:.5 E5:.5 D5:.5 | C5:1 A4:1 G4:.5 G4:.5 | A4:1 D5:1 B4:1 | C5:2 G4:1';
  const WW_B = 'C5:1 C5:1 C5:1 | B4:2 B4:1 | C5:1 B4:1 A4:1 | G4:2 D5:1 | E5:1 D5:1 C5:1 | G5:1 G4:1 G4:.5 G4:.5 | A4:1 D5:1 B4:1 | C5:2 G4:1';
  const ww_a = 'C F D G E Am G C', ww_b = 'C G Am G C C G C';

  /* "V lesu rodilas yolochka": Leonid Bekman, 1905. G4^ is the upbeat and already sounds in the key of the next verse. */
  const yolka = last => 'E5:1 E5:1 D5:1 E5:1 | C5:1 G4:1 G4:1 G4:1 | E5:1 E5:1 F5:1 D5:1 | G5:3 G4:1 | A4:1 A4:1 F5:1 F5:1 | E5:1 D5:1 C5:1 G4:1 | E5:1 E5:1 D5:1 E5:1 | ' + (last ? 'C5:4' : 'C5:3 G4^:1');
  const YOLKA = 'C C C+G G F C C+G C';
  /* "Deck the Halls": traditional, words 1862 */
  const deck = 'G5:1.5 F5:.5 E5:1 D5:1 | C5:1 D5:1 E5:1 C5:1 | D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | C5:1 B4:1 C5:2 | G5:1.5 F5:.5 E5:1 D5:1 | C5:1 D5:1 E5:1 C5:1 | D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | C5:1 B4:1 C5:2 | ' +
    'D5:1.5 E5:.5 F5:1 D5:1 | E5:1.5 F5:.5 G5:1 D5:1 | E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 | B5:1 A5:1 G5:2 | G5:1.5 F5:.5 E5:1 D5:1 | C5:1 D5:1 E5:1 C5:1 | A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 | E5:1 D5:1 C5:2';
  const DECK = 'C C G+C G+C C C G+C G+C G C C+G D+G C C F+C G+C';

  /* Not about any holiday. Three melodies whose composers died more than 100 years ago, in arrangements made for this game. */
  /* "Ode to Joy": Ludwig van Beethoven (1770-1827), Symphony No. 9, 1824 */
  const ODE = 'E5:1 E5:1 F5:1 G5:1 | G5:1 F5:1 E5:1 D5:1 | C5:1 C5:1 D5:1 E5:1 | ';
  const ODE_A = ODE + 'E5:1.5 D5:.5 D5:2', ODE_B = ODE + 'D5:1.5 C5:.5 C5:2', ODE_M = 'D5:1 D5:1 E5:1 C5:1 | D5:1 E5:.5 F5:.5 E5:1 C5:1 | D5:1 E5:.5 F5:.5 E5:1 D5:1 | C5:1 D5:1 G4:2';
  const ode_a = 'C G+C C+G G', ode_b = 'C G+C C+G G+C', ode_m = 'G+C G+C G+E Am+G';
  /* "Can-can" (Galop infernal): Jacques Offenbach (1819-1880), Orpheus in the Underworld, 1858. CAN_U is a small interlude written for this game. */
  const CAN = 'C5:2 D5:.5 F5:.5 E5:.5 D5:.5 | G5:1 G5:1 G5:.5 A5:.5 E5:.5 F5:.5 | D5:1 D5:1 D5:.5 F5:.5 E5:.5 D5:.5 | ';
  const CAN_A = CAN + 'C5:.5 C6:.5 B5:.5 A5:.5 G5:.5 F5:.5 E5:.5 D5:.5', CAN_B = CAN + 'C5:.5 G5:.5 D5:.5 E5:.5 C5:2', can_a = 'C+G C G C+G', can_b = 'C+G C G C';
  const CAN_U = 'G5:1 G5:1 E5:1 E5:1 | F5:.5 E5:.5 D5:.5 C5:.5 D5:2 | F5:1 F5:1 D5:1 D5:1 | E5:.5 D5:.5 C5:.5 B4:.5 C5:2', can_u = 'C G G C';
  const CAN_V = 'G5:1 G5:1 E5:1 E5:1 | A5:.5 G5:.5 F5:.5 E5:.5 D5:2 | B4:.5 C5:.5 D5:.5 E5:.5 F5:1 D5:1 | C5:1 E5:1 C5:2', can_v = 'C F+G G C';
  /* "In the Hall of the Mountain King": Edvard Grieg (1843-1907), Peer Gynt, 1875. It starts on tiptoe and gets faster and faster. */
  const KING = 'A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:1 | D#5:.5 B4:.5 D#5:1 D5:.5 A#4:.5 D5:1 | A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:.5 A5:.5 | ';
  const KING_A = KING + 'G5:.5 E5:.5 C5:.5 E5:.5 G5:2', KING_Z = KING + 'A5:1 E5:1 A5:2', king_a = 'Am B+Bb Am C', king_z = 'Am B+Bb Am Am';
  const KING_M = 'E5:.5 F#5:.5 G#5:.5 A5:.5 B5:.5 G#5:.5 B5:1 | C6:.5 G#5:.5 C6:1 B5:.5 G#5:.5 B5:1 | E5:.5 F#5:.5 G#5:.5 A5:.5 B5:.5 G#5:.5 B5:1 | C6:.5 G#5:.5 C6:1 B5:2', king_m = 'E Cx+E E Cx+E';
  const ALL = [0, 1, 2, 3];

  /* use: which beats of the bar may become a square. Each part is a little busier than the last. */
  const SONGS = {
    jingle: { group: 'winter', title: 'Jingle Bells', bpm: 100, bar: 4, intro: 2, parts: [
      { notes: JB_VERSE, chords: 'C C C F F G G C C C C F F G G C', use: [0, 2] },
      { notes: JB_CHORUS, chords: 'C C C C F C D G C C C C F C G C', use: [0, 1, 2, 3] } ] },
    wish: { group: 'winter', title: 'We Wish You a Merry Christmas', bpm: 126, bar: 3, intro: 3, up: 'G4', parts: [
      { notes: WW_A, chords: ww_a, use: [0] }, { notes: WW_B, chords: ww_b, use: [0, 2] },
      { notes: WW_A, chords: ww_a, use: [0, 1] }, { notes: WW_B, chords: ww_b, use: [0, 1, 2] },
      { notes: WW_A, chords: ww_a, use: [0, 1, 2] } ] },
    /* the long ones: the key climbs, the voice changes, a quiet verse in the middle */
    yolka: { group: 'winter', title: 'В лесу родилась ёлочка', bpm: 138, bar: 4, intro: 2, up: 'G4', parts: [
      { notes: yolka(), chords: YOLKA, use: [0, 2] }, { notes: yolka(), chords: YOLKA, use: [0, 2] },
      { notes: yolka(), chords: YOLKA, use: [0, 2, 3], voice: 'low' }, { notes: yolka(), chords: YOLKA, use: [0, 1, 2, 3] },
      { notes: yolka(), chords: YOLKA, use: [0, 2], key: 2, voice: 'soft' }, { notes: yolka(), chords: YOLKA, use: [0, 1, 2, 3], key: 2 },
      { notes: yolka(), chords: YOLKA, use: [0, 2, 3], key: 4, voice: 'low' }, { notes: yolka(true), chords: YOLKA, use: [0, 1, 2, 3], key: 4, voice: 'full' } ] },
    deck: { group: 'winter', title: 'Deck the Halls', bpm: 144, bar: 4, intro: 2, parts: [
      { notes: deck, chords: DECK, use: [0, 2] }, { notes: deck, chords: DECK, use: [0, 2, 3], voice: 'low' },
      { notes: deck, chords: DECK, use: [0, 2], key: 2, voice: 'soft' }, { notes: deck, chords: DECK, use: [0, 1, 2, 3], key: 4, voice: 'full' } ] },
    ode: { group: 'any', title: 'Ode to Joy', by: 'Beethoven', bpm: 118, bar: 4, intro: 2, kit: 'march', parts: [
      { notes: ODE_A, chords: ode_a, use: [0, 2], voice: 'low' }, { notes: ODE_B, chords: ode_b, use: [0, 2], voice: 'low' }, { notes: ODE_M, chords: ode_m, use: [0, 2, 3], voice: 'low' }, { notes: ODE_B, chords: ode_b, use: ALL, voice: 'low' },
      { notes: ODE_A, chords: ode_a, use: [0, 2, 3] }, { notes: ODE_B, chords: ode_b, use: ALL }, { notes: ODE_M, chords: ode_m, use: [0, 2, 3], voice: 'soft' }, { notes: ODE_B, chords: ode_b, use: ALL },
      { notes: ODE_A, chords: ode_a, use: ALL, key: 2, voice: 'full', bpm: 126 }, { notes: ODE_B, chords: ode_b, use: ALL, key: 2, voice: 'full', bpm: 126 }, { notes: ODE_M, chords: ode_m, use: ALL, key: 2, voice: 'full', bpm: 126 }, { notes: ODE_B, chords: ode_b, use: ALL, key: 2, voice: 'full', bpm: 126 } ] },
    cancan: { group: 'any', title: 'Can-can', by: 'Offenbach', bpm: 146, bar: 4, intro: 2, kit: 'galop', parts: [
      { notes: CAN_A, chords: can_a, use: [0, 2], voice: 'soft' }, { notes: CAN_B, chords: can_b, use: [0, 2], voice: 'soft' }, { notes: CAN_A, chords: can_a, use: [0, 2, 3] }, { notes: CAN_B, chords: can_b, use: [0, 2, 3] },
      { notes: CAN_U, chords: can_u, use: [0, 2], voice: 'low' }, { notes: CAN_V, chords: can_v, use: ALL, voice: 'low' }, { notes: CAN_A, chords: can_a, use: ALL, key: 2 }, { notes: CAN_B, chords: can_b, use: ALL, key: 2 },
      { notes: CAN_U, chords: can_u, use: [0, 2], key: 2, voice: 'soft' }, { notes: CAN_V, chords: can_v, use: [0, 2, 3], key: 2, voice: 'soft' }, { notes: CAN_A, chords: can_a, use: ALL, key: 4, voice: 'full', bpm: 154 }, { notes: CAN_B, chords: can_b, use: ALL, key: 4, voice: 'full', bpm: 154 },
      { notes: CAN_A, chords: can_a, use: ALL, key: 5, voice: 'full', bpm: 164 }, { notes: CAN_B, chords: can_b, use: ALL, key: 5, voice: 'full', bpm: 164 } ] },
    king: { group: 'any', title: 'Mountain King', by: 'Grieg', bpm: 104, bar: 4, intro: 2, kit: 'troll', minor: true, parts: [
      { notes: KING_A, chords: king_a, use: [0, 2], up: -12, voice: 'pluck', bpm: 104 }, { notes: KING_A, chords: king_a, use: [0, 2], up: -12, voice: 'pluck', bpm: 108 }, { notes: KING_M, chords: king_m, use: [0, 2, 3], up: -12, voice: 'pluck', bpm: 113 }, { notes: KING_A, chords: king_a, use: ALL, up: -12, voice: 'pluck', bpm: 118 },
      { notes: KING_A, chords: king_a, use: [0, 2, 3], voice: 'low', bpm: 124 }, { notes: KING_A, chords: king_a, use: ALL, voice: 'low', bpm: 130 }, { notes: KING_M, chords: king_m, use: ALL, voice: 'low', bpm: 137 }, { notes: KING_A, chords: king_a, use: ALL, voice: 'low', bpm: 144 },
      { notes: KING_A, chords: king_a, use: ALL, voice: 'full', bpm: 152 }, { notes: KING_A, chords: king_a, use: ALL, voice: 'full', bpm: 160 }, { notes: KING_M, chords: king_m, use: ALL, voice: 'full', bpm: 169 }, { notes: KING_Z, chords: king_z, use: ALL, voice: 'full', bpm: 178 } ] }
  };
  const CHORDS = { C: [48, 52, 55], F: [53, 57, 60], G: [55, 59, 62], D: [50, 54, 57], Am: [57, 60, 64], E: [52, 56, 59], B: [47, 51, 54], Bb: [46, 50, 53], Cx: [48, 52, 56] };

  /* The rules at a given speed. Faster songs bring squares closer together, so the tap window and the travel time shrink too. */
  function pace(speed, win) {
    const gap = 1.5 / Math.pow(Math.max(1, speed), .6), w = Math.round(Math.min(win, gap * .36) * 1000) / 1000;
    return { gap, win: w, early: Math.round(Math.min(.7, gap - w - .05) * 1000) / 1000, travel: 4 / Math.sqrt(Math.max(1, speed)) };
  }
  const LEAD = 3.9; // seconds before the first square, whatever the speed

  /* A song as lists of times. Every part may have its own tempo. */
  function buildSong(id, speed) {
    const s = SONGS[id], beatOf = p => 60 / ((p.bpm || s.bpm) * (speed || 1)), beat = beatOf(s.parts[0]);
    const intro = Math.max(s.intro, Math.ceil(LEAD / (s.bar * beat) - .01)), melody = [], chords = [], spots = [], pulse = [];
    let now = 0;
    const count = (d, isIntro) => { for (let b = 0; b < s.bar; b++) pulse.push({ t: now + b * d, b, d, intro: isIntro }); };
    for (let i = 0; i < intro; i++) { count(beat, true); now += s.bar * beat; }
    if (s.up) melody.push({ t: now - beat, m: midi(s.up), d: beat, voice: 'soft' });
    s.parts.forEach((p, k) => {
      const bars = p.notes.split('|'), ch = p.chords.split(' '), key = p.key || 0, nextKey = (s.parts[k + 1] || p).key || 0, d = beatOf(p);
      if (bars.length !== ch.length) throw new Error('Chords do not match the bars: ' + s.title);
      bars.forEach((b, i) => {
        let at = 0;
        b.trim().split(/\s+/).forEach(tok => {
          const [n, len] = tok.split(':'), t = now + at * d, up = n.endsWith('^');
          melody.push({ t, m: midi(n.replace('^', '')) + (up ? nextKey : key) + (p.up || 0), d: +len * d, voice: p.voice });
          if (p.use.includes(at)) spots.push(t);
          at += +len;
        });
        if (Math.abs(at - s.bar) > 1e-9) throw new Error('Bar length wrong: ' + b);
        const h = ch[i].split('+').map(c => CHORDS[c].map(x => x + key));
        chords.push({ t: now, d, notes: h[0], half: h[1] || h[0], soft: p.voice === 'soft' || p.voice === 'pluck' });
        count(d, false); now += s.bar * d;
      });
    });
    const last = s.parts[s.parts.length - 1].key || 0;
    return { id, title: s.title, beat, bar: s.bar, intro, kit: s.kit || 'bells', melody, chords, spots, pulse, beats: pulse.filter(p => !p.intro).map(p => p.t), end: now, finale: (s.minor ? [69, 72, 76, 81] : [72, 76, 79, 84]).map(m => m + last) };
  }

  /* With many players on one line the song needs more squares, or everybody would wait too long for a turn.
     Works on the beats of the song (or on your own taps) and adds the halves and quarters in between. */
  function crowd(song, players) {
    if (players <= 8) return song.spots;
    const step = Math.max(.27, Math.min(.62, 7.5 / players)) * .92, from = song.spots[0], to = song.spots[song.spots.length - 1], keep = [];
    (song.beats || song.spots).forEach(t => { if (t >= from - .001 && t <= to + .001 && (!keep.length || t - keep[keep.length - 1] >= step)) keep.push(t); });
    const out = [];
    keep.forEach((t, i) => { out.push(t); if (i + 1 === keep.length) return; const gap = keep[i + 1] - t; let parts = 1; while (parts < 4 && gap / (parts * 2) >= step) parts *= 2; for (let j = 1; j < parts; j++) out.push(t + gap * j / parts); });
    return out;
  }

  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* Share the squares out evenly. One color never gets two squares closer than gap seconds. */
  function makeChart(song, colors, seed, gap) { // colors = number of players
    const r = rng(seed), n = Array(colors).fill(0), last = Array(colors).fill(-9), out = [];
    let prev = -1, before = -9;
    crowd(song, colors).forEach(t => {
      if (t - before < .14) return; // closer than this nobody could follow
      let ok = [...n.keys()].filter(c => t - last[c] >= gap - 1e-6);
      if (ok.length > 1) ok = ok.filter(c => c !== prev);
      if (!ok.length) return;
      const min = Math.min(...ok.map(c => n[c])); ok = ok.filter(c => n[c] === min);
      const c = ok[Math.floor(r() * ok.length)];
      n[c]++; last[c] = t; prev = c; before = t; out.push([Math.round(t * 1000) / 1000, c]);
    });
    return out;
  }

  /* What does a tap at song time t mean for this color? done = Set of note numbers already used. */
  function judge(chart, color, t, done, win, early) {
    let best = -1, bd = 9;
    chart.forEach(([nt, c], i) => {
      if (c !== color || done.has(i)) return;
      const d = Math.abs(t - nt); if (d < bd) { bd = d; best = i; }
    });
    if (best < 0) return { k: 'x' };
    const d = t - chart[best][0];
    if (Math.abs(d) <= win) return { k: 'h', n: best, d };
    if (d < 0 && d >= -early) return { k: 'e', n: best, d };   // too early: this square is spent
    return { k: 'x' };                                          // nothing near: harmless
  }

  function connect() {
    const L = window.Lib, cfg = window.GAME_CONFIG || {};
    if (!/^https?:\/\//.test(cfg.databaseURL || '')) throw new Error('config.js has no databaseURL');
    try { localStorage.removeItem('firebase:previous_websocket_failure'); } catch (e) {}
    const db = L.getDatabase(L.initializeApp({ databaseURL: cfg.databaseURL }));
    const net = { db, offset: 0, online: false, watch: [] };
    L.onValue(L.ref(db, '.info/serverTimeOffset'), s => { net.offset = s.val() || 0; });
    L.onValue(L.ref(db, '.info/connected'), s => { net.online = !!s.val(); net.watch.forEach(f => f(net.online)); });
    /* The library waits up to 5 minutes between retries. A party cannot, so we nudge it ourselves. */
    let downSince = Date.now(), last = Date.now();
    net.watch.push(on => { if (!on) { downSince = Date.now(); last = downSince - 4500; } });
    const nudge = () => { last = Date.now(); try { localStorage.removeItem('firebase:previous_websocket_failure'); } catch (e) {} L.goOffline(db); L.goOnline(db); };
    setInterval(() => { if (!net.online && !document.hidden && Date.now() - last > 7000) nudge(); }, 500);
    window.addEventListener('online', () => setTimeout(() => { if (!net.online) nudge(); }, 300));
    /* The clock. The library asks the server for its time only once, while connecting. If that moment is slow, the clock is
       half a second off and a perfect tap looks early. So we ask several times and trust the fastest answer. */
    let answers = [], fix = null, tuning = false;
    net.now = () => Date.now() + (fix ? fix.off : net.offset);
    net.tune = async (room, who, times) => {
      if (tuning || !net.online) return; tuning = true;
      for (let i = 0; i < times; i++) {
        try {
          const r = L.push(net.ref(`rooms/${room}/taps`)), a = Date.now(), p = performance.now();
          await L.set(r, { p: who, r: 0, k: 'c', n: 0, d: { '.sv': 'timestamp' } });
          const trip = performance.now() - p, v = (await L.get(r)).val(); L.remove(r).catch(() => {});
          const guess = v && trip > 40 && Math.abs(v.d - a - net.offset) < 4; // our own estimate came back instead of the server's time
          if (v && !guess && trip < 4000) {
            const shift = a - p; // jumps when the phone slept or its clock was changed: older answers are then dropped
            answers = answers.filter(x => Math.abs(x.shift - shift) < 50 && a - x.at < 600000);
            answers.push({ off: v.d - a - trip / 2, trip, at: a, shift });
            fix = answers.reduce((x, y) => y.trip < x.trip ? y : x);
          }
        } catch (e) { break; }
        await new Promise(k => setTimeout(k, 150));
      }
      tuning = false;
    };
    net.ref = p => L.ref(db, p);
    return net;
  }
  const ms = d => { const a = Math.abs(Math.round(d)); return a <= 30 ? 'Spot on' : a + (d < 0 ? ' ms early' : ' ms late'); };
  const svg = (i, cls) => { const e = emb(i), [x, y, w] = e.view; return `<svg class="${cls || ''}" viewBox="${x} ${y} ${w} ${w}" aria-hidden="true"><path fill="${e.ink}" d="${e.icon}"/></svg>`; };
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const id = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const b = crypto.getRandomValues(new Uint8Array(n)); b.forEach(x => s += a[x % a.length]); return s; };

  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  window.Game = { EMBLEMS: EMB.length, emb, SONGS, LEAD, count, pace, buildSong, makeChart, judge, connect, svg, ms, store, id, rng };
})();
