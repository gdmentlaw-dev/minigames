// 고양이 빵집: 3분 동안 반죽하고, 굽고, 파는 2D 타이쿤
(() => {
  const ID = 'meow-bakery';
  const $ = (id) => document.getElementById(id);
  const src = (n) => `./img/${n}.webp`;
  const img = (n, c = '', x = '') => `<img src="${src(n)}" class="${c}" alt="" ${x}>`;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // 사이트가 옛 index.html을 잠깐 기억하고 있어도 멈추지 않게, 없는 것은 여기서 채워요
  const FX = window.BakeryFx || new Proxy({}, { get: () => () => {} });
  if (!$('spark')) { const c = document.createElement('canvas'); c.id = 'spark'; $('stage').insertBefore(c, $('fx')); }
  if (!$('chase')) { const d = document.createElement('div'); d.id = 'chase'; d.hidden = true; document.body.append(d); }

  // ---------- 숫자 조절하는 곳 (난이도는 여기만 바꾸면 돼요) ----------
  const PLAY = 180;            // 한 판 길이(초)
  const MIX = 1.1;             // 반죽 시간
  const OK_TIME = 3.8;         // 다 익은 뒤 타기 전까지 시간
  const PEAK_TIME = 18;        // 피크타임 길이
  const AD_TIME = 25;          // 광고 효과 길이
  const AD_MULT = 3;           // 광고 효과: 수입 몇 배
  const AD_COST = 50;          // 광고비 (50 = 5만 원)
  const CLOWN_TIME = 6;        // 거리에서 춤추는 시간
  const AD_CROWD = ['vip', 'rude', 'vip', 'rude', 'vip', 'rude', 'vip']; // 광고를 보고 오는 큰손들 (단골 VIP와 진상)
  const VIP_EVERY = 10;        // 몇 번 연속 성공하면 단골 VIP가 오는지
  const LAST_CALL = 20;        // 문 닫기 몇 초 전부터 서두르는지
  const CROWD = [5, 7];        // 호객·광고로 몰려오는 손님 수 (최소, 최대)
  const HARD_AT = 150;         // 한 판에 이만큼 벌면 하드 모드가 열려요 (150 = 15만 원)
  const WHOLE_AT = 1000;       // 지금까지 번 돈이 이만큼이면 홀케이크가 열려요 (1000 = 100만 원)
  const WHOLE_RATE = { normal: 0.12, vip: 0.3 }; // 홀케이크 주문 빈도 (보통 손님, 단골 VIP)
  const OVEN_COST = 50;        // 하드 모드에서 오븐 한 대 더 (50 = 5만 원)
  const MODES = {              // wait 참을성, gap 손님 오는 간격, rude 진상 비율, vip 단골 비율, ok 타기 전까지 시간, fine 놓쳤을 때 벌금
    normal: { wait: 1, gap: 1, rude: 0.16, vip: 0, ok: OK_TIME, fine: 1 },
    hard: { wait: 0.7, gap: 0.72, rude: 0.27, vip: 0.1, ok: 3, fine: 3 },
  };
  const INGS = [['flour', '밀가루'], ['milk', '우유'], ['butter', '버터'], ['choco', '초코칩'], ['strawberry', '딸기']];
  const MENU = {
    butter: { name: '버터쿠키', need: ['flour', 'butter'], bake: 2.9, price: 4, art: 'butter-cookie', final: 'butter-cookie-done' },
    choco: { name: '초코칩쿠키', need: ['flour', 'butter', 'choco'], bake: 3.2, price: 4, art: 'choco-cookie', final: 'choco-cookie-done' },
    muffin: { name: '머핀', need: ['flour', 'milk'], bake: 3.5, price: 6, art: 'muffin', final: 'muffin-done' },
    cake: { name: '딸기케익', need: ['flour', 'milk', 'butter'], bake: 4.2, price: 8, art: 'cake', final: 'cake-done', top: true },
    whole: { name: '초코 홀케이크', need: ['flour', 'milk', 'butter', 'choco'], bake: 6.5, price: 18, art: 'whole', final: 'whole-done', top: true },
  };
  const ALL = Object.keys(MENU);
  const KINDS = ALL.filter((k) => k !== 'whole');
  const CATS = ['mackerel', 'tuxedo', 'white', 'gray', 'calico'];
  const RUDE_CATS = CATS.filter((c) => c !== 'tuxedo'); // 턱시도는 착해서 진상이 없어요
  const RUDE_SAY = '<img src="./img/say-americano.svg" alt="아이스 아메리카노">'; // 진상이 찾는 없는 메뉴 (궁서체 그림)
  const SLOT_X = [4, 242, 480];
  const TYPE = {
    normal: { wait: [30, 36], tag: '' },
    rude: { wait: [19, 22], tag: '진상 손님' },
    picky: { wait: [42, 46], tag: '이것만 줘!' },
    group: { wait: [52, 58], tag: '단체 주문' },
    vip: { wait: [40, 44], tag: '단골 VIP' },
  };
  const keyOf = (l) => [...new Set(l)].sort().join('+');
  const BY_KEY = Object.fromEntries(ALL.map((k) => [keyOf(MENU[k].need), k]));

  // ---------- 저장 (예전 3D 버전의 누적 수입을 이어받아요) ----------
  const LS = ID + '_state';
  let cloud = false;
  let save = { lifetime: 0, best: 0, plays: 0, seen: 0 }; // seen: 오픈 소식을 본 것 (1 하드, 2 홀케이크)
  // 돈은 1 = 1,000원으로 계산하고, 화면에는 원으로 보여 줘요 (랭킹 점수 단위는 '천원')
  const won = (n) => `${(n * 1000).toLocaleString('ko-KR')}원`;
  const num = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  const readSave = (r) => { if (r && typeof r === 'object') save = { lifetime: num(r.lifetime), best: num(r.best), plays: num(r.plays), seen: num(r.seen) }; };
  const man = (n) => `${Math.ceil(n / 10).toLocaleString('ko-KR')}만원`;
  const hardOpen = () => save.best >= HARD_AT;
  const wholeOpen = () => save.lifetime >= WHOLE_AT;
  const ready = (async () => {
    try { readSave(JSON.parse(localStorage.getItem(LS))); } catch (e) { /* 저장값 없음 */ }
    const hub = window.MiniHub;
    if (!hub) return;
    try {
      const p = await hub.init(ID);
      if (!p || !p.id || p.id === 'offline') return;
      const r = await hub.load();
      save = { lifetime: 0, best: 0, plays: 0, seen: 0 };
      readSave(r);
      // 저장값을 못 읽었어도 누적 수입이 줄지 않게, 랭킹에 있는 내 기록과 비교해 큰 쪽을 써요
      if (hub.getMyBest) { const b = await hub.getMyBest().catch(() => null); save.lifetime = Math.max(save.lifetime, num(b)); }
      cloud = true;
    } catch (e) { console.error('저장 데이터를 불러오지 못했어요.', e); }
  })();
  async function finishSave(income) {
    await ready;
    save.lifetime += income; save.best = Math.max(save.best, income); save.plays += 1;
    try { localStorage.setItem(LS, JSON.stringify(save)); } catch (e) { /* 저장 공간 없음 */ }
    if (!cloud) return;
    try { await window.MiniHub.save({ ...save }); } catch (e) { console.error(e); }
    // 랭킹은 누적 수입으로 보내요. 통합 사이트가 오늘 늘어난 만큼을 오늘 순위로 계산해요.
    try { await window.MiniHub.submitScore(save.lifetime); } catch (e) { console.error(e); }
  }

  async function markSeen(bit) { // 오픈 소식은 한 번만 보여 줘요
    save.seen |= bit;
    try { localStorage.setItem(LS, JSON.stringify(save)); } catch (e) { /* 저장 공간 없음 */ }
    if (cloud) { try { await window.MiniHub.save({ ...save }); } catch (e) { console.error(e); } }
  }
  let mode = 'normal';
  try { if (localStorage.getItem(ID + '_mode') === 'hard') mode = 'hard'; } catch (e) { /* 무시 */ }
  const setMode = (m) => { mode = m; try { localStorage.setItem(ID + '_mode', m); } catch (e) { /* 무시 */ } };
  const lounge = location.pathname.includes('/cgames/'); // 통합 사이트(토큰을 주는 곳)에서 열렸는지

  // ---------- 소리 ----------
  let ac = null;
  let muted = false;
  try { muted = localStorage.getItem(ID + '_mute') === '1'; } catch (e) { /* 무시 */ }
  function beep(list, type = 'triangle', vol = 0.12) {
    if (muted) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      list.forEach(([f, t, d]) => {
        const o = ac.createOscillator(); const g = ac.createGain(); const s = ac.currentTime + t;
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.001, s + d);
        o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d);
      });
    } catch (e) { /* 소리를 못 내는 환경 */ }
  }
  // 쉬익, 콜록, 우르릉 같은 바람 소리. from -> to 로 높낮이가 바뀌어요
  let hiss = null;
  function whoosh(from, to, dur, vol = 0.12, type = 'bandpass', at = 0) {
    if (muted) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1; }
      const n = ac.createBufferSource(); const f = ac.createBiquadFilter(); const g = ac.createGain(); const s = ac.currentTime + at;
      n.buffer = hiss; n.loop = true; f.type = type; f.Q.value = 1.1; f.frequency.setValueAtTime(from, s); f.frequency.exponentialRampToValueAtTime(to, s + dur);
      g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(vol, s + Math.min(0.04, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0008, s + dur);
      n.connect(f).connect(g).connect(ac.destination); n.start(s); n.stop(s + dur + 0.02);
    } catch (e) { /* 소리를 못 내는 환경 */ }
  }
  function slide(f0, f1, dur, vol = 0.1, type = 'triangle', at = 0) { // 미끄러지는 소리
    if (muted) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(); const g = ac.createGain(); const s = ac.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + dur);
      g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0008, s + dur); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + dur + 0.02);
    } catch (e) { /* 무시 */ }
  }
  const sfx = {
    ing: { flour: () => whoosh(900, 300, 0.22, 0.16), milk: () => { slide(420, 900, 0.1, 0.1, 'sine'); slide(520, 1100, 0.1, 0.08, 'sine', 0.09); }, butter: () => slide(300, 150, 0.14, 0.16, 'sine'), choco: () => [0, 0.04, 0.08, 0.13].forEach((t) => slide(rnd(900, 1500), 700, 0.05, 0.06, 'square', t)), strawberry: () => slide(600, 1300, 0.12, 0.12, 'sine') },
    mix: () => { for (let i = 0; i < 9; i += 1) whoosh(i % 2 ? 1500 : 900, i % 2 ? 900 : 1500, 0.13, 0.07, 'bandpass', i * 0.12); slide(150, 230, 1.05, 0.045, 'sawtooth'); },
    doughOk: () => beep([[784, 0, 0.1], [1047, 0.08, 0.1], [1319, 0.16, 0.22]], 'triangle', 0.13),
    fart: () => { slide(150, 62, 0.42, 0.16, 'sawtooth'); slide(110, 55, 0.3, 0.12, 'square', 0.36); },
    door: () => { slide(240, 120, 0.12, 0.14, 'triangle'); whoosh(600, 200, 0.16, 0.1); },
    fresh: () => beep([[1319, 0, 0.1], [1661, 0.06, 0.1], [1976, 0.12, 0.1], [2637, 0.18, 0.4]], 'sine', 0.11),
    berry: () => { slide(500, 1500, 0.14, 0.14, 'sine'); beep([[2093, 0.14, 0.25], [2637, 0.2, 0.3]], 'sine', 0.09); },
    love: () => beep([[1047, 0, 0.1], [1319, 0.07, 0.1], [1568, 0.14, 0.2]], 'sine', 0.08),
    huff: () => { whoosh(700, 1500, 0.16, 0.13); whoosh(700, 1500, 0.2, 0.15, 'bandpass', 0.24); }, // 씩씩!
    trash: () => { whoosh(2400, 500, 0.2, 0.16); slide(180, 80, 0.14, 0.14, 'triangle', 0.12); },
    poof: () => { whoosh(260, 1400, 0.5, 0.24, 'lowpass'); whoosh(1200, 220, 1.5, 0.15, 'lowpass', 0.35); [0.9, 1.15, 1.7, 1.92].forEach((t) => whoosh(900, 420, 0.13, 0.22, 'bandpass', t)); }, // 펑! 그리고 콜록콜록
    thunder: () => { whoosh(300, 60, 0.9, 0.34, 'lowpass'); slide(110, 45, 0.7, 0.18, 'sawtooth'); },
    rage: () => { slide(520, 130, 0.3, 0.12, 'sawtooth'); slide(390, 98, 0.36, 0.12, 'square', 0.06); whoosh(500, 120, 0.4, 0.2, 'lowpass'); },
    vip: () => beep([[784, 0, 0.12], [988, 0.1, 0.12], [1175, 0.2, 0.12], [1568, 0.3, 0.16], [1976, 0.42, 0.5], [2349, 0.42, 0.5]], 'triangle', 0.12),
    combo: (n) => { const b = 523 * 2 ** (Math.min(n, 30) / 30); beep([[b, 0, 0.1], [b * 1.26, 0.07, 0.1], [b * 1.5, 0.14, 0.1], [b * 2, 0.21, 0.35]], 'square', 0.055); },
    cheer: () => { whoosh(700, 1800, 0.9, 0.12); beep([[523, 0, 0.14], [659, 0.13, 0.14], [784, 0.26, 0.14], [1047, 0.39, 0.5], [1319, 0.39, 0.5], [1568, 0.39, 0.5]], 'triangle', 0.13); },
    chase: () => { [0, 0.16, 0.32].forEach((t) => slide(90, 60, 0.12, 0.3, 'sine', t)); beep([[659, 0.48, 0.12], [880, 0.6, 0.45]], 'square', 0.07); },
    tap: () => beep([[520, 0, 0.07]]),
    bell: () => beep([[1180, 0, 0.3], [1570, 0.08, 0.4]], 'sine', 0.09),
    ding: () => beep([[1320, 0, 0.15], [1760, 0.12, 0.35]], 'sine', 0.13),
    coin: () => beep([[880, 0, 0.08], [1175, 0.07, 0.08], [1568, 0.14, 0.2]], 'square', 0.05),
    coins: (big) => { // 짤랑짤랑
      const n = big ? 16 : 7; const list = [];
      for (let i = 0; i < n; i += 1) { const t = i * (big ? 0.052 : 0.062) + Math.random() * 0.025; const f = pick([2093, 2349, 2637, 3136, 3520, 4186]); list.push([f, t, 0.16], [f * 1.51, t, 0.09]); }
      beep(list, 'sine', big ? 0.075 : 0.06);
      if (big) beep([[1047, 0, 0.1], [1319, 0.08, 0.1], [1568, 0.16, 0.1], [2093, 0.24, 0.35]], 'square', 0.045);
    },
    tick: (n) => beep([[n === 1 ? 1320 : 880, 0, 0.12]], 'square', 0.05),
    bad: () => beep([[230, 0, 0.16], [165, 0.14, 0.3]], 'sawtooth', 0.07),
    alarm: () => beep([[740, 0, 0.12], [590, 0.16, 0.12]], 'square', 0.05),
    peak: () => beep([[659, 0, 0.1], [784, 0.1, 0.1], [988, 0.2, 0.1], [1319, 0.3, 0.3]], 'square', 0.06),
  };
  // ---------- 배경음악 (직접 만든 멜로디를 코드로 연주해요. 숫자는 음높이, 0은 쉼표) ----------
  let musicOff = false;
  try { musicOff = localStorage.getItem(ID + '_music') === 'off'; } catch (e) { /* 무시 */ }
  const CH = { C: [48, 64, 67, 72], Am: [45, 64, 69, 72], F: [41, 65, 69, 72], G: [43, 62, 67, 71], Dm: [50, 65, 69, 74], Em: [40, 64, 67, 71], D: [50, 66, 69, 74] };
  const SONG = {
    shop: [['C', 76, 0, 79, 0, 84, 0, 79, 0], ['Am', 81, 0, 79, 76, 0, 0, 72, 0], ['F', 77, 0, 81, 0, 79, 77, 76, 0], ['G', 74, 0, 0, 76, 74, 0, 71, 0],
      ['C', 76, 0, 79, 0, 84, 0, 86, 84], ['Am', 81, 0, 84, 81, 79, 0, 76, 0], ['Dm', 77, 0, 74, 0, 77, 79, 81, 0], ['G', 79, 0, 74, 76, 72, 0, 0, 0],
      ['F', 81, 0, 0, 81, 84, 0, 81, 0], ['G', 79, 0, 0, 79, 83, 0, 79, 0], ['Em', 76, 0, 79, 0, 83, 0, 79, 0], ['Am', 81, 0, 76, 0, 72, 0, 0, 0],
      ['F', 77, 0, 81, 0, 84, 0, 81, 77], ['G', 79, 0, 83, 0, 86, 0, 83, 79], ['C', 84, 0, 79, 0, 76, 0, 79, 0], ['C', 84, 0, 0, 0, 0, 0, 0, 0]],
    dance: [['G', 79, 83, 86, 83, 91, 0, 86, 0], ['C', 88, 84, 88, 91, 88, 84, 79, 0], ['D', 90, 88, 86, 84, 81, 78, 74, 78], ['G', 79, 83, 86, 88, 91, 0, 91, 0]],
  };
  const BPM = { shop: 104, peak: 136, hurry: 158, dance: 160 };
  const M = { mode: null, song: '', pos: 0, next: 0, out: null, timer: 0, noise: null };
  function tone(m, t, d, v, type) {
    const o = ac.createOscillator(); const g = ac.createGain();
    o.type = type; o.frequency.value = 440 * 2 ** ((m - 69) / 12);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g).connect(M.out); o.start(t); o.stop(t + d + 0.02);
  }
  function tick(t, v, hz) { // 찰찰 소리
    if (!M.noise) { M.noise = ac.createBuffer(1, ac.sampleRate * 0.06, ac.sampleRate); const d = M.noise.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    const n = ac.createBufferSource(); const f = ac.createBiquadFilter(); const g = ac.createGain();
    n.buffer = M.noise; f.type = 'highpass'; f.frequency.value = hz; g.gain.value = v; n.connect(f).connect(g).connect(M.out); n.start(t);
  }
  function playAhead() {
    if (!M.mode || !ac) return;
    if (M.next < ac.currentTime) M.next = ac.currentTime + 0.05;
    while (M.next < ac.currentTime + 0.3) {
      const bars = SONG[M.song]; const bar = bars[Math.floor(M.pos / 8) % bars.length]; const i = M.pos % 8; const t = M.next;
      const [low, ...chord] = CH[bar[0]]; const note = bar[i + 1]; const dance = M.song === 'dance';
      if (note) { tone(note, t, dance ? 0.28 : 0.5, 0.1, dance ? 'square' : 'triangle'); tone(note + 12, t, 0.22, dance ? 0.05 : 0.028, 'sine'); }
      if (i % 4 === 0) tone(low + (i === 4 ? 7 : 0), t, 0.32, 0.15, 'triangle');
      if (i % 4 === 2) chord.forEach((c) => tone(c, t, 0.16, 0.036, 'triangle'));
      if (dance || M.mode !== 'shop') tick(t, i % 4 === 2 ? 0.16 : 0.06, i % 4 === 2 ? 2500 : 7000);
      M.pos += 1; M.next += 30 / BPM[M.mode];
    }
  }
  function music(mode) {
    if (musicOff) mode = null;
    if (mode === M.mode) return;
    const song = mode === 'dance' ? 'dance' : mode ? 'shop' : '';
    try {
      if (song !== M.song) {
        if (M.out) { const o = M.out; o.gain.setTargetAtTime(0, ac.currentTime, 0.06); setTimeout(() => o.disconnect(), 600); M.out = null; }
        clearInterval(M.timer); M.song = song; M.pos = 0; M.next = 0;
        if (song) {
          ac = ac || new (window.AudioContext || window.webkitAudioContext)();
          if (ac.state === 'suspended') ac.resume();
          M.out = ac.createGain(); M.out.gain.value = song === 'dance' ? 0.8 : 0.95; M.out.connect(ac.destination); M.timer = setInterval(playAhead, 80);
        }
      }
      M.mode = mode; playAhead();
    } catch (e) { M.mode = mode; /* 소리를 못 내는 환경 */ }
  }
  const drawMute = () => {
    const b = $('mute2'); const c = $('music2');
    if (b) b.textContent = muted ? '효과음 켜기' : '효과음 끄기';
    if (c) c.textContent = musicOff ? '음악 켜기' : '음악 끄기';
  };
  const toggleMusic = () => { musicOff = !musicOff; try { localStorage.setItem(ID + '_music', musicOff ? 'off' : 'on'); } catch (e) { /* 무시 */ } drawMute(); };
  const toggleMute = () => { muted = !muted; try { localStorage.setItem(ID + '_mute', muted ? '1' : '0'); } catch (e) { /* 무시 */ } drawMute(); };

  // ---------- 화면 맞추기 ----------
  // 노트북·패드처럼 넓은 화면: 양옆에 가게를 이어 그리고, 자리가 되면 레시피판을 띄워요
  function wide(left, top, s) {
    ['L', 'R'].forEach((side) => {
      let w = $('wing' + side); let n = $('note' + side);
      if (!w) {
        w = document.createElement('div'); w.id = 'wing' + side; w.className = 'wing'; n = document.createElement('aside'); n.id = 'note' + side; n.className = 'note2';
        n.innerHTML = side === 'L' ? noteRecipe() : `<h3>손님 안내</h3>${guide()}`;
        document.body.insertBefore(w, $('stage')); document.body.insertBefore(n, $('hud'));
      }
      w.hidden = left < 6; if (!w.hidden && !w.firstChild) w.innerHTML = img(side === 'L' ? 'wing-left' : 'wing-right');
      w.style.transform = `translate(${left + (side === 'L' ? -1125 : 900) * s}px,${top}px) scale(${s})`;
      n.hidden = left < 236; n.style[side === 'L' ? 'left' : 'right'] = `${(left - Math.min(310, left - 36)) / 2}px`; n.style.width = `${Math.min(310, left - 36)}px`;
    });
  }
  const noteRecipe = () => `<h3>레시피</h3>${recipes()}<p>재료 담기 → 섞기 → 오븐 → 초록 칸에서 꺼내기</p>`;
  const guide = () => `<div class="rec who">${[
    ['턱시도', '딸기케익만 먹어요', img('tuxedo-wait', 'main')],
    ['진상', '제일 먼저 줘야 해요. 잘 달래면 수고비 5,000원', `<i>${img('gray-angry', 'main')}${img('sunglasses', 'main')}</i>`],
    ['단골 VIP', '10번 연속 성공하면 와요. 2배로 내요', `<i>${img('white-happy', 'main')}<img src="./img/crown.svg" class="cr" alt=""></i>`],
    ['광고', '5만원! 큰손들이 몰려와요', img('chef', 'main')],
    ['호객', '무료! 평범한 손님들이 와요', img('chef-clown', 'main')],
  ].map(([t, d, im]) => `<div>${im}<b>${t}<em>${d}</em></b></div>`).join('')}</div>`;
  function fit() {
    const w = innerWidth; const h = innerHeight;
    const s = Math.min(w / 900, h / 1600);
    const sw = 900 * s; const sh = 1600 * s;
    const left = (w - sw) / 2; const top = h - sh;
    $('stage').style.transform = `translate(${left}px,${top}px) scale(${s})`;
    Object.assign($('sky').style, { transform: `translate(${left}px,0) scale(${s})`, width: '900px', height: `${top / s + 2}px` });
    wide(left, top, s);
    const inset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0;
    const gap = top + 118 * s; // 차양 아래쪽 끝
    const k = Math.min(1.3, sw / 390); // 정보창 크기 (좁은 창에서도 글씨가 안 깨지게)
    Object.assign($('hud').style, { left: `${left + 8 * k}px`, width: `${sw / k - 16}px`, top: `${Math.max(inset + 4, (gap - 52 * k) / 2)}px`, transform: `scale(${k})` });
  }
  document.documentElement.style.setProperty('--sat', 'env(safe-area-inset-top)');
  addEventListener('resize', fit);

  // ---------- 게임 상태 ----------
  let G = null;
  let raf = 0;
  const fresh = () => ({
    hard: mode === 'hard' && hardOpen(), first: save.plays === 0, two: false, ovHand: 0,
    on: true, paused: false, t: PLAY, last: 0, money: 0, combo: 0, bestCombo: 0,
    bowl: [], mix: null, dough: null, ovens: [null, null], rack: [null, null, null, null], sel: -1,
    cust: [null, null, null], spawn: 0.7, empty: 0, peak: 0, mult: 2, clown: 0, crowd: 0, ads: 0, vip: 0, rich: [], hold: 0, lastCall: false, count: 6,
    peaks: [rnd(38, 62), rnd(100, 135)], lulls: [rnd(24, 32), rnd(74, 88), rnd(138, 146)], lull: 0,
    sold: 0, lost: 0, burnt: 0, n: 0,
  });

  const rule = () => MODES[G.hard ? 'hard' : 'normal'];
  function setImg(el, n) { const u = src(n); if (el.getAttribute('src') !== u) el.setAttribute('src', u); }
  function pill(el, text, cls = '') { el.hidden = !text; if (el.textContent !== text) el.textContent = text; el.className = 'pill ' + cls; }
  let toastT = 0;
  function toast(m) { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 1500); }
  let banT = 0;
  function banner(m, ms = 1600) {
    const b = $('banner'); b.hidden = true; void b.offsetWidth; b.textContent = m; b.hidden = false;
    clearTimeout(banT); banT = setTimeout(() => { b.hidden = true; }, ms);
  }
  function float(x, y, m, bad) {
    const d = document.createElement('div'); d.className = 'float' + (bad ? ' bad' : ''); d.textContent = m;
    d.style.left = x + 'px'; d.style.top = y + 'px'; $('fx').append(d); setTimeout(() => d.remove(), 1200);
  }
  function fly(n, x0, y0, x1, y1) {
    const d = document.createElement('div'); d.innerHTML = `<img src="${n.includes('/') ? n : src(n)}" alt="" width="110" height="110">`; d.className = 'fly';
    d.style.left = x0 - 55 + 'px'; d.style.top = y0 - 55 + 'px'; $('fx').append(d); void d.offsetWidth;
    d.style.transform = `translate(${x1 - x0}px,${y1 - y0}px) scale(.6)`; setTimeout(() => d.remove(), 290);
  }
  // 손님이 계산하고 나가면 금색 동전이 와르르!
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function coins(paid) {
    const big = G.peak > 0; const n = big ? 30 : 11;
    sfx.coins(big);
    const t = document.createElement('div'); t.className = 'cash' + (big ? ' big' : ''); t.textContent = `+${won(paid)}`; $('fx').append(t); setTimeout(() => t.remove(), 1100);
    if (calm.matches) return;
    for (let i = 0; i < n; i += 1) {
      const d = document.createElement('img'); d.src = './img/coin.svg'; d.alt = ''; d.className = 'coin';
      const w = big ? rnd(84, 150) : rnd(66, 96); d.style.width = d.style.height = w + 'px'; $('fx').append(d);
      const dx = rnd(-1, 1) * (big ? 430 : 260); const up = rnd(0.5, 1) * (big ? 560 : 330); const fall = rnd(260, 520); const spin = rnd(-540, 540);
      const at = (k, o = 1) => { const y = -4 * up * k * (1 - k) * 1.15 + fall * k * k; return { transform: `translate(${dx * k}px,${y}px) rotate(${spin * k}deg) scaleX(${Math.cos(k * 9 + i).toFixed(2)})`, opacity: o }; };
      const a = d.animate([{ transform: 'scale(.2)', opacity: 1 }, ...[0.12, 0.25, 0.38, 0.5, 0.62, 0.74, 0.86].map((k) => at(k)), at(1, 0)], { duration: rnd(750, big ? 1300 : 1050), delay: rnd(0, big ? 220 : 90), easing: 'linear', fill: 'both' });
      a.onfinish = () => d.remove();
    }
  }
  function addMoney(n) { G.money = Math.max(0, G.money + n); }

  function quake(big) { const el = $('stage'); el.classList.remove('quake', 'quake2'); void el.offsetWidth; el.classList.add(big ? 'quake2' : 'quake'); }
  function flash(color) { const d = document.createElement('div'); d.className = 'flash'; d.style.background = color; $('fx').append(d); setTimeout(() => d.remove(), 500); }

  // ---------- 손님 ----------
  const boss = () => G.cust.find((c) => c && c.type === 'rude' && !c.gone); // 지금 버티고 있는 진상
  function newCustomer(i) {
    const late = 1 - G.t / PLAY;
    let type = 'normal';
    const r = Math.random();
    if (G.n >= 2) {
      const a = rule().rude + late * 0.06; const v = a + rule().vip;
      if (r < a && !boss()) type = 'rude';
      else if (r < v) type = r < a ? 'normal' : 'vip';
      else if (r < v + 0.14) type = 'picky';
      else if (r < v + 0.24 + late * 0.02 && !G.cust.some((c) => c && c.type === 'group')) type = 'group';
    }
    if (G.vip) { G.vip -= 1; type = 'vip'; } else if (G.rich.length) { // 광고 큰손: 진상은 한 번에 한 마리만
      const k = Math.max(0, G.rich.findIndex((t) => t !== 'rude' || !boss()));
      type = boss() && G.rich[k] === 'rude' ? 'normal' : G.rich[k]; G.rich.splice(k, 1);
    }
    const used = G.cust.filter(Boolean).map((c) => c.cat);
    const pool = (type === 'rude' || type === 'group' ? RUDE_CATS : CATS).filter((x) => !used.includes(x));
    const cat = pick(pool.length ? pool : CATS);
    const menu = cat === 'tuxedo' ? ['cake'] : type === 'picky' ? KINDS.slice(0, 3) : KINDS; // 턱시도는 딸기케익만 먹어요
    let want;
    if (type === 'picky') { const k = pick(menu); want = [k, k]; if (k !== 'cake' && Math.random() < 0.4) want.push(k); }
    else if (type === 'group') want = Array.from({ length: 4 }, () => pick(menu));
    else if (type === 'vip') want = [pick(menu), pick(menu)];
    else want = Array.from({ length: type === 'normal' && Math.random() < 0.25 + late * 0.2 ? 2 : 1 }, () => pick(menu));
    // 홀케이크: 비싸고 오래 걸려서 가끔, 한 손님이 하나만 시켜요
    if (wholeOpen() && cat !== 'tuxedo' && (type === 'normal' || type === 'vip') && G.n >= 2 && G.t > 25 && Math.random() < WHOLE_RATE[type]) want[0] = 'whole';
    const wait = rnd(...TYPE[type].wait) * (1 - late * 0.12) * rule().wait * (G.first ? 1.35 : 1) + (want[0] === 'whole' ? 5 : 0);
    const c = { type, cat, want: want.map((k) => ({ k, done: false })), wait, left: wait, i, face: '', gone: false, paid: 0 };
    const el = document.createElement('button');
    el.className = 'cust in' + (type === 'vip' ? ' vip' : ''); el.style.left = SLOT_X[i] + 'px';
    el.setAttribute('aria-label', `${TYPE[type].tag || '손님'}: ${want.map((k) => MENU[k].name).join(', ')}`);
    el.innerHTML = `<span class="body">${img(c.cat + '-wait', 'face')}${type === 'rude' ? img('sunglasses') : ''}${type === 'vip' ? '<img src="./img/crown.svg" class="crown" alt="">' : ''}</span>
      <span class="bubble${want.length > 2 ? ' many' : ''}">${TYPE[type].tag ? `<span class="tag ${type}">${TYPE[type].tag}</span>` : ''}
      ${type === 'rude' ? '<span class="say" hidden></span>' : ''}<span class="orders">${want.map((k) => img(MENU[k].final, '', `data-k="${k}"`)).join('')}</span><span class="bar" style="display:block"><i></i></span></span>`;
    el.onpointerdown = (e) => { e.preventDefault(); tapCustomer(c); };
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') tapCustomer(c); };
    c.el = el; c.barEl = el.querySelector('.bar'); c.sayEl = el.querySelector('.say'); c.sayT = 1.4; c.faceEl = el.querySelector('.face');
    $('customers').append(el); G.cust[i] = c; G.n += 1;
    setTimeout(() => el.classList.remove('in'), 460);
    if (type !== 'rude') sfx.bell();
    if (type === 'rude') { sfx.thunder(); FX.rude(cx(c), 640); quake(); flash('rgba(40,30,60,.55)'); }
    if (type === 'group') banner('단체 손님 등장!');
    if (type === 'vip') { banner('단골 VIP 등장! 2배로 내요'); sfx.vip(); FX.vip(cx(c), 560); flash('rgba(255,225,110,.6)'); }
  }
  // 진상은 기다리는 동안 없는 메뉴를 자꾸 찾아요
  function mutter(c, dt) {
    if (!c.sayEl) return;
    c.sayT -= dt;
    if (c.sayT > 0) return;
    if (c.sayEl.hidden) { c.sayEl.innerHTML = RUDE_SAY; c.sayEl.hidden = false; c.sayT = 1.5; } else { c.sayEl.hidden = true; c.sayT = 3.5; }
  }
  // 기다리는 손님의 혼잣말: 처음 온 사장님에게는 다정하게, 하드 모드에서는 씩씩거려요
  function chat(c, r) {
    if (c.chat || c.type === 'rude' || r > (G.hard ? 0.5 : 0.7) || !(G.hard || G.first)) return;
    c.chat = true;
    const d = document.createElement('span'); d.className = 'chat' + (G.hard ? ' hot' : ''); d.textContent = G.hard ? '제꺼 언제 나와요!' : '천천히 하세요~';
    c.el.append(d); setTimeout(() => d.remove(), 2100); if (G.hard) sfx.huff();
  }
  function face(c, f) { if (c.face !== f) { c.face = f; setImg(c.faceEl, `${c.cat}-${f}`); c.el.classList.toggle('mad', f === 'angry'); } }
  function leave(c, f) {
    c.gone = true; face(c, f); c.el.querySelector('.bubble').hidden = true;
    c.el.classList.add('out', f === 'happy' ? 'joy' : 'rant');
    const g = G;
    setTimeout(() => { c.el.remove(); if (g.cust[c.i] === c) g.cust[c.i] = null; }, f === 'happy' ? 1050 : 1850);
  }
  const cx = (c) => SLOT_X[c.i] + 134;
  function shout(c, text) {
    const d = document.createElement('div'); d.className = 'rage'; d.innerHTML = text;
    const x = Math.min(690, Math.max(210, cx(c))); d.style.left = x + 'px'; d.style.setProperty('--tail', `${cx(c) - x}px`);
    $('fx').append(d); setTimeout(() => d.remove(), 1900);
  }
  function nudge(c) { c.el.classList.remove('nudge'); void c.el.offsetWidth; c.el.classList.add('nudge'); }
  function angryLeave(c, why, loss) {
    G.lost += 1; G.combo = 0; sfx.rage(); FX.angry(cx(c), 560); quake(true);
    if (c.type === 'rude') {
      loss += 3;
      G.cust.forEach((o) => { if (o && o !== c && !o.gone) o.left -= o.wait * 0.2; });
      toast('진상 때문에 옆 손님도 짜증이 났어요');
    }
    shout(c, why);
    if (loss) { addMoney(-loss); float(cx(c), 690, `-${won(loss)}`, true); }
    leave(c, 'angry');
  }
  function tapCustomer(c) {
    if (!live() || c.gone) return;
    const b0 = boss();
    if (b0 && b0 !== c) { toast('진상: 내가 먼저야! 나부터 줘!'); nudge(b0); sfx.bad(); return; } // 진상부터 받아야 해요
    let s = G.sel;
    if (s < 0) s = G.rack.findIndex((it) => it && it.q === 'ok' && c.want.some((w) => !w.done && w.k === it.k));
    if (s < 0) {
      toast(G.rack.some(Boolean) ? '줄 빵을 먼저 누르고 손님을 눌러요' : '줄 수 있는 빵이 없어요');
      return;
    }
    const it = G.rack[s];
    const w = c.want.find((x) => !x.done && x.k === it.k);
    G.sel = -1;
    const awful = it.q === 'raw' || it.q === 'burnt' || it.q === 'fail';
    if (!w && !awful) { c.left -= c.wait * 0.12; G.combo = 0; sfx.bad(); toast('이거 안 시켰는데요?'); drawRack(); return; }
    G.rack[s] = null; drawRack();
    fly(srcOf(it), 346 + s * 99, 820, cx(c), 620);
    if (awful) { // 못 먹을 걸 주면 환불
      const back = MENU[(w || c.want.find((x) => !x.done)).k].price + c.paid; // 먼저 받은 돈까지 환불
      angryLeave(c, '너나 먹어!', back);
      return;
    }
    w.done = true;
    c.el.querySelector(`[data-k="${it.k}"]:not(.done)`).classList.add('done');
    const bald = it.q === 'sponge'; // 딸기 없는 딸기케익: 받아는 주는데 반값에 연속 기록 끝
    if (bald) { G.combo = 0; shout(c, '딸기 어디 갔어?'); sfx.bad(); } else G.combo += 1;
    G.bestCombo = Math.max(G.bestCombo, G.combo); G.sold += 1;
    let pay = bald ? MENU[it.k].price / 2 : MENU[it.k].price;
    if (!bald && c.left / c.wait > 0.55) pay += 1;              // 빨리 주면 팁
    if (c.type === 'rude') pay += 5;                   // 진상을 잘 달래면 수고비 5,000원
    if (G.combo && G.combo % 5 === 0) { pay += 3; banner(`${G.combo}연속 성공! +3,000원`, 1100); FX.combo(G.combo); sfx.combo(G.combo); }
    if (G.combo && G.combo % VIP_EVERY === 0 && G.t > 12) { G.vip += 1; G.spawn = Math.min(G.spawn, 0.6); }
    const all = c.want.every((x) => x.done);
    if (all && c.type === 'group') pay += 8;
    if (all && c.type === 'picky') pay += 3;
    if (c.type === 'vip') pay *= 2;                    // 단골은 2배로 내요
    if (G.peak > 0) pay *= G.mult;
    addMoney(pay); c.paid += pay; if (!all) { sfx.coin(); float(cx(c), 500, `+${won(pay)}`); }
    if (all) {
      if (bald) { leave(c, 'angry'); float(cx(c), 690, `+${won(pay)}`); } else { leave(c, 'happy'); coins(c.paid); FX.love(cx(c), 600, c.type === 'vip' ? 20 : 9); sfx.love(); }
      if (c.type === 'rude') { // 진상이 사라지면 기다리던 손님들 기분이 풀려요
        G.cust.forEach((o) => { if (o && o !== c && !o.gone) { o.left = Math.min(o.wait, o.left + o.wait * 0.25); float(cx(o), 700, '속 시원~'); } });
        toast('진상 처리 성공! 수고비 +5,000원');
      }
    } else c.left = Math.min(c.wait, c.left + c.wait * 0.12);
  }

  // ---------- 조리 ----------
  const OV = [[750, 940], [445, 1000]]; // 오븐 자리 (원래 오븐, 더 들인 오븐)
  const live = () => G && G.on && !G.paused && G.clown <= 0 && G.hold <= 0;
  const srcOf = (it) => (it.q === 'fail' ? './img/dough-fail.svg' : src(artOf(it)));
  const artOf = (it) => (it.q === 'ok' ? MENU[it.k].final : `${MENU[it.k].art}-${it.q}`);
  function tapIng(i) {
    if (!live()) return;
    const n = INGS[i][0];
    if (n === 'strawberry') { // 구운 케익이 있으면 딸기를 올려요
      const s = G.rack.findIndex((it) => it && it.q === 'sponge');
      if (s >= 0) { G.rack[s].q = 'ok'; fly('ing-strawberry', 810, 1400, 346 + s * 99, 820); sfx.berry(); setTimeout(() => FX.berry(346 + s * 99, 820), 240); drawRack(); return; }
    }
    if (G.mix || G.dough) { toast(G.mix ? '지금 섞는 중이에요' : '반죽을 먼저 오븐에 넣어요'); return; }
    if (G.bowl.includes(n)) { toast('이미 넣은 재료예요'); return; }
    G.bowl.push(n); fly('ing-' + n, 90 + i * 180, 1400, 110, 950); FX.tap(90 + i * 180, 1420); sfx.ing[n](); setTimeout(() => FX.ing(n, 110, 930), 230); drawBowl();
  }
  function tapMixer() {
    if (!live() || G.mix) return;
    if (G.dough) {
      if (G.dough === 'fail') { // 망한 반죽도 접시에 꺼내서 손님한테 줄 수 있어요 (추천은 안 해요)
        const s = G.rack.indexOf(null);
        if (s < 0) { toast('접시가 꽉 찼어요!'); return; }
        G.rack[s] = { k: '', q: 'fail' }; G.dough = null; G.bowl = []; sfx.bad(); toast('망한 반죽... 줄까요, 버릴까요?'); drawBowl(); drawRack(); return;
      }
      const n = G.ovens.findIndex((o, i) => !o && (i === 0 || G.two));
      if (n < 0) { toast(G.two ? '오븐 두 대가 다 차 있어요' : '오븐이 아직 차 있어요'); return; }
      fly(MENU[G.dough].need.includes('choco') ? 'dough-choco' : 'dough', 130, 960, OV[n][0], 950);
      G.ovens[n] = { k: G.dough, t: 0, at: performance.now(), rang: false, burnt: false }; G.dough = null; sfx.door(); drawBowl(); return;
    }
    if (!G.bowl.length) { toast('아래에서 재료를 골라 담아요'); return; }
    G.mix = { t: MIX, k: (G.bowl.length === 4 && !wholeOpen() ? '' : BY_KEY[keyOf(G.bowl)]) || 'fail' }; sfx.mix();
  }
  // 하드 모드: 번 돈으로 오븐을 한 대 더 들여요 (이번 판에서만)
  function buyOven() {
    if (!live() || !G.hard || G.two) return;
    if (G.money < OVEN_COST) { toast(`오븐은 ${man(OVEN_COST)}이에요. 조금만 더 벌어요!`); return; }
    addMoney(-OVEN_COST); G.two = true; float(OV[1][0], 900, `-${won(OVEN_COST)}`, true);
    sfx.door(); sfx.fresh(); quake(); FX.ready(OV[1][0], 1000); banner('오븐이 두 대! 팍팍 구워요', 1400); draw();
  }
  function tapOven(n) {
    if (!live()) return;
    const o = G.ovens[n];
    if (!o) { if (G.dough) tapMixer(); else toast('오븐이 비어 있어요'); return; }
    if (performance.now() - o.at < 500) return; // 두 번 눌림 방지
    const s = G.rack.indexOf(null);
    if (s < 0) { toast('접시가 꽉 찼어요!'); return; }
    const b = MENU[o.k].bake;
    const q = o.t < b ? 'raw' : o.t > b + rule().ok ? 'burnt' : MENU[o.k].top ? 'sponge' : 'ok';
    if (q === 'burnt') G.burnt += 1;
    G.rack[s] = { k: o.k, q }; G.ovens[n] = null;
    fly(artOf(G.rack[s]), OV[n][0], 950, 346 + s * 99, 820);
    if (q === 'raw') sfx.bad(); else if (q === 'burnt') { sfx.trash(); FX.trash(OV[n][0], 930); } else { sfx.fresh(); setTimeout(() => FX.fresh(346 + s * 99, 820), 250); }
    if (q === 'raw') toast('앗, 아직 덜 익었어요');
    if (q === 'burnt') toast('다 타버렸어요...');
    if (q === 'sponge') toast('이제 딸기를 올려요!');
    drawRack();
  }
  function tapRack(i) {
    if (!live() || !G.rack[i]) return;
    G.sel = G.sel === i ? -1 : i; sfx.tap(); drawRack();
  }
  function tapTrash() {
    if (!live()) return;
    const toss = () => { sfx.trash(); FX.trash(84, 1160); };
    if (G.sel >= 0) { G.rack[G.sel] = null; G.sel = -1; toss(); drawRack(); return; }
    if (G.dough || G.bowl.length) { if (G.mix) return; G.dough = null; G.bowl = []; toss(); drawBowl(); return; }
    const bad = G.rack.findIndex((it) => it && (it.q === 'burnt' || it.q === 'raw' || it.q === 'fail'));
    if (bad >= 0) { G.rack[bad] = null; toss(); drawRack(); return; }
    toast('버릴 빵을 먼저 눌러요');
  }
  function startPeak(sec, m, mult = 2) { G.mult = G.peak > 0 ? Math.max(G.mult, mult) : mult; G.peak = Math.max(G.peak, sec); G.spawn = 0.2; G.lull = 0; banner(m, 1900); sfx.peak(); FX.party(); flash('rgba(255,216,77,.6)'); }
  const isEmpty = () => !G.cust.some(Boolean);
  function crowd() { G.crowd = Math.round(rnd(...CROWD)); G.spawn = 0.2; G.lull = 0; }
  function tapAd() {
    if (!live()) return;
    if (!isEmpty()) { toast('광고는 손님이 없을 때만 할 수 있어요'); return; }
    if (G.money < AD_COST) { toast(`광고비 ${won(AD_COST)}이 필요해요`); return; }
    addMoney(-AD_COST); G.ads += 1; float(670, 1120, `-${won(AD_COST)}`, true);
    $('ad').hidden = false; setTimeout(() => { $('ad').hidden = true; }, 2600);
    startPeak(AD_TIME, `큰손들이 몰려와요! 수입 ${AD_MULT}배`, AD_MULT); crowd(); G.rich = [...AD_CROWD]; G.crowd = G.rich.length;
  }
  function tapClown() {
    if (!live()) return;
    if (!isEmpty()) { toast('호객은 손님이 없을 때만 할 수 있어요'); return; }
    G.clown = CLOWN_TIME; G.sel = -1; G.lull = 0; drawRack(); street(true); FX.party(60);
  }
  // 가게 밖 거리에서 춤추기
  function street(open) {
    const el = $('street'); el.hidden = !open; $('sky').classList.toggle('out', open); ['wingL', 'wingR'].forEach((i) => { if ($(i)) $(i).classList.toggle('out', open); });
    if (!open) { el.innerHTML = ''; return; }
    const cats = [...CATS].sort(() => Math.random() - 0.5);
    el.innerHTML = `<img class="layer" src="${src('street')}" alt="">
      ${cats.map((c, i) => `<span class="walk w${i}">${img(c + '-wait')}${img(c + '-happy', 'hap')}</span>`).join('')}
      <span class="dance">${img('chef-clown')}</span>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<img class="note n${i}" src="./img/note${(i % 2) + 1}.svg" alt="">`).join('')}
      <span class="shout">갓 구운 빵 있어요~!</span><span class="left"><i></i></span>`;
  }

  // ---------- 그리기 ----------
  function drawBowl() {
    const list = G.mix || G.dough ? [] : G.bowl;
    const k = list.join();
    if ($('bowl').dataset.k === k) return;
    $('bowl').dataset.k = k; $('bowl').innerHTML = list.map((n) => img('ing-' + n)).join('');
  }
  function drawRack() {
    [...$('rack').children].forEach((el, i) => {
      const it = G.rack[i]; el.innerHTML = it ? `<img src="${srcOf(it)}" alt="">` : ''; el.classList.toggle('sel', G.sel === i);
      el.setAttribute('aria-label', it ? `${it.k ? MENU[it.k].name : '망한 반죽'}${{ fail: '', ok: '', raw: ' (덜 익음)', burnt: ' (탐)', sponge: ' (딸기 필요)' }[it.q]}` : '빈 접시');
      el.dataset.q = it ? `${it.k}:${it.q}` : '';
    });
  }
  function draw() {
    const g = G;
    if (g.on && !g.paused) music(g.clown > 0 ? 'dance' : g.t <= LAST_CALL ? 'hurry' : g.peak > 0 ? 'peak' : 'shop');
    $('time').textContent = `${Math.floor(Math.ceil(g.t) / 60)}:${String(Math.ceil(g.t) % 60).padStart(2, '0')}`;
    checkPass(g);
    $('time').parentNode.classList.toggle('hot', g.t <= 20);
    $('money').textContent = won(g.money); $('combo').textContent = g.combo;
    $('comboChip').classList.toggle('hot', g.combo >= 5);
    $('stage').classList.toggle('peak', g.peak > 0); $('hud').classList.toggle('hurry', g.t <= LAST_CALL);
    // 반죽기
    setImg($('mixer').firstElementChild, g.mix ? 'mixer-on' : g.dough ? 'mixer-ready' : 'mixer-empty');
    $('mixer').classList.toggle('run', !!g.mix);
    const mp = $('mixer').lastElementChild;
    if (g.mix) pill(mp, '섞는 중'); else if (g.dough === 'fail') pill(mp, '망한 반죽 꺼내기', 'red');
    else if (g.dough) pill(mp, `${MENU[g.dough].name} 굽기`, g.ovens[0] && (!g.two || g.ovens[1]) ? '' : 'go'); else if (g.bowl.length) pill(mp, '섞기', 'go'); else pill(mp, '');
    // 오븐
    let burn = false;
    [['oven', 'smoke', 'gauge'], ['oven2', 'smoke2', 'gauge2']].forEach(([ov, sm, ga], n) => {
      const o = g.ovens[n]; const el = $(ov); if (n) { el.hidden = !g.two; }
      const b = o ? MENU[o.k].bake : 0; const ok = rule().ok; const hot = !!o && o.t > b + ok; const done = !!o && !hot && o.t >= b; burn = burn || hot;
      setImg(el.firstElementChild, !o ? 'oven-off' : hot ? 'oven-burn' : 'oven-on');
      el.classList.toggle('burn', hot); $(sm).hidden = !hot;
      pill(el.lastElementChild, hot ? '탄다 타!' : done ? '꺼내기!' : '', hot ? 'red go' : 'go');
      $(ga).hidden = !o; if (!o) return;
      const full = b + ok + 1.2; const gg = $(ga).children;
      gg[0].style.left = `${(b / full) * 100}%`; gg[0].style.width = `${(ok / full) * 100}%`; gg[1].style.width = `${(1.2 / full) * 100}%`;
      gg[2].style.left = `${Math.min(97, (o.t / full) * 100)}%`;
    });
    $('stage').classList.toggle('hardmode', g.hard); $('hud').classList.toggle('hardmode', g.hard);
    const rich = g.hard && !g.two && g.money >= OVEN_COST; // 돈이 모이면 손가락이 잠깐 알려 줘요
    $('buyOven').hidden = !g.hard || g.two; $('buyOven').classList.toggle('off', !rich); $('hand3').hidden = !(rich && g.ovHand < 7);
    // 치즈냥
    const ch = $('chef'); const mode = burn ? 'panic' : g.mix ? 'work' : '';
    setImg(ch, { panic: 'chef-back-panic', work: 'chef-back-work', '': 'chef-back' }[mode]); ch.className = 'pass ' + mode;
    // 버튼
    const empty = isEmpty();
    $('adBtn').classList.toggle('off', !empty || g.money < AD_COST); $('clownBtn').classList.toggle('off', !empty);
    const lonely = g.empty > 0.8 && g.clown <= 0;
    $('wind').hidden = !lonely; $('clownBtn').classList.toggle('call', lonely); $('adBtn').classList.toggle('call', lonely && g.money >= AD_COST);
    $('hand1').hidden = !(lonely && g.money >= AD_COST); $('hand2').hidden = !lonely; // 또잉또잉 손가락
    $('queue').hidden = !g.crowd; if (g.crowd) $('queue').textContent = `밖에 줄 선 ${g.rich.length ? '큰손' : '손님'} ${g.crowd}마리`;
    if (g.clown > 0) { const b2 = $('street').querySelector('.left i'); if (b2) b2.style.transform = `scaleX(${g.clown / CLOWN_TIME})`; }
    // 손님
    const jam = boss();
    g.cust.forEach((c) => {
      if (!c || c.gone) return;
      const r = Math.max(0, c.left / c.wait); c.barEl.firstElementChild.style.transform = `scaleX(${r})`;
      c.el.classList.toggle('wait', !!jam && c !== jam); c.barEl.classList.toggle('low', r < 0.3); c.barEl.classList.toggle('mid', r >= 0.3 && r < 0.6); chat(c, r); face(c, r < (g.hard ? 0.45 : 0.3) ? 'angry' : 'wait');
      const s = g.sel >= 0 ? g.rack[g.sel] : null; c.el.classList.toggle('can', !!s && (!s.k || c.want.some((w) => !w.done && w.k === s.k)));
    });
  }

  // ---------- 매 순간 ----------
  function step(dt) {
    const g = G; g.t -= dt; const past = PLAY - g.t;
    if (g.mix && g.clown <= 0) { g.mix.t -= dt; if (g.mix.t <= 0) { g.dough = g.mix.k; g.mix = null; g.bowl = []; if (g.dough === 'fail') { sfx.fart(); FX.stink(110, 940); toast('레시피가 틀렸어요!'); } else { sfx.doughOk(); FX.doughOk(110, 930); } drawBowl(); } else { if (Math.random() < 0.5) FX.mixing(110, 940); drawBowl(); } }
    if (!g.lastCall && g.t <= LAST_CALL) { g.lastCall = true; banner('곧 문 닫아요! 서둘러요!', 1900); sfx.alarm(); flash('rgba(240,50,60,.45)'); quake(); }
    if (g.t <= g.count - 1) { g.count = Math.ceil(g.t); if (g.count > 0) sfx.tick(g.count); } // 5, 4, 3, 2, 1
    let burn = false;
    g.ovens.forEach((o, n) => {
      if (!o) return;
      const [ox, oy] = OV[n]; o.t += dt; const b = MENU[o.k].bake;
      if (!o.rang && o.t >= b) { o.rang = true; sfx.ding(); FX.ready(ox, oy); }
      const hot = o.t > b + rule().ok; burn = burn || hot;
      if (hot && !o.burnt) { o.burnt = true; sfx.poof(); sfx.alarm(); FX.smokeOut(ox, 900); quake(true); banner('오븐이 타고 있어요!', 1400); g.cust.forEach((c) => { if (c && !c.gone) setTimeout(() => float(cx(c), 640, '콜록!', true), rnd(700, 1500)); }); }
      if (hot && Math.random() < dt * 9) FX.smoulder(ox, 830);
    });
    if (g.hard && !g.two && g.money >= OVEN_COST) g.ovHand += dt;
    g.peak = Math.max(0, g.peak - dt);
    if (g.clown > 0) { g.clown -= dt; if (g.clown <= 0) { g.clown = 0; street(false); crowd(); banner('손님이 몰려와요!', 1500); } }
    if (g.peaks.length && past >= g.peaks[0]) { g.peaks.shift(); startPeak(PEAK_TIME, '피크타임! 수입 2배'); }
    if (g.lulls.length && past >= g.lulls[0] && g.peak <= 0 && !g.crowd) { g.lulls.shift(); g.lull = 34; } // 한산한 시간: 가게가 비고 6초 지나면 끝
    g.lull = Math.max(0, g.lull - dt);
    // 손님 기다림 (탄 냄새가 나면 1.7배 빨리 화나요)
    const jam = boss(); // 진상 때문에 못 받는 동안 다른 손님은 천천히 지쳐요
    g.cust.forEach((c) => { if (!c || c.gone) return; c.left -= dt * (burn ? 1.7 : 1) * (jam && c !== jam ? 0.5 : 1); mutter(c, dt); if (c.left <= 0) angryLeave(c, '장사 그딴식으로<br>하지마!', rule().fine); });
    g.empty = g.cust.some(Boolean) ? 0 : g.empty + dt;
    if (g.lull > 0 && g.empty > 8) { g.lull = 0; g.spawn = 0; }
    if ((g.lull <= 0 || g.vip) && g.t > 6 && g.clown <= 0) {
      g.spawn -= dt;
      if (g.spawn <= 0) {
        const free = [0, 1, 2].filter((i) => !g.cust[i]);
        if (free.length) { newCustomer(pick(free)); if (g.crowd) g.crowd -= 1; g.spawn = g.crowd ? rnd(0.5, 1) : g.peak > 0 ? rnd(1, 2.2) : (rnd(5.2, 8.2) - (past / PLAY) * 1.6) * rule().gap * (g.first ? 1.2 : 1); } else g.spawn = g.crowd ? 0.3 : 0.8;
      }
    }
    if (g.t <= 0) { g.t = 0; end(); }
  }
  function loop(now) {
    if (!G || !G.on) return;
    const dt = Math.min(0.1, (now - G.last) / 1000 || 0); G.last = now;
    if (G.hold > 0) { G.hold -= dt; raf = requestAnimationFrame(loop); return; } // 추격 화면이 뜬 동안은 시간이 멈춰요
    if (!G.paused) { step(dt); if (G.on) draw(); }
    if (G.on) raf = requestAnimationFrame(loop);
  }

  // ---------- 바로 위 사람 추격 ----------
  // 팀 사이트에서는 오늘 번 돈, 통합 사이트에서는 지금까지 번 돈 순위로 비교해요
  async function board() {
    const hub = window.MiniHub; if (!hub || !hub.getGameRanking) return null;
    const me = hub.getPlayer && hub.getPlayer(); if (!me || !me.id) return null;
    let rows = null; let today = false;
    if (hub.getGainRanking) { try { rows = await hub.getGainRanking(ID, 'today', 1000); today = true; } catch (e) { rows = null; } }
    if (!rows) { today = false; try { rows = await hub.getGameRanking(ID, 1000); } catch (e) { return null; } }
    if (!Array.isArray(rows)) return null;
    rows = rows.map((x) => ({ id: x.player_id, name: String(x.name || '?'), score: Number(x.score) || 0, avatar: x.avatar })).sort((a, b) => b.score - a.score);
    const i = rows.findIndex((x) => x.id === me.id);
    return { rows, i, me: i >= 0 ? rows[i].score : 0, today };
  }
  let chaseT = 0; let chaseAt = 0;
  function closeChase() { clearTimeout(chaseT); $('chase').hidden = true; if (G) G.hold = 0; }
  function bigChase(small, name, main, sub, kind, ms, face) {
    const el = $('chase'); el.hidden = true; void el.offsetWidth; el.className = kind;
    el.innerHTML = '<div class="rays"></div><div class="in"><span class="face"></span><small></small><strong></strong><b></b><em></em></div>';
    if (face && window.MiniHub && window.MiniHub.avatar) { try { el.querySelector('.face').innerHTML = window.MiniHub.avatar(face, 92); } catch (e) { /* 얼굴 없이 */ } }
    [['small', small], ['strong', name], ['b', main], ['em', sub]].forEach(([q, t]) => { el.querySelector(q).textContent = t; });
    el.hidden = false; chaseAt = performance.now(); clearTimeout(chaseT); chaseT = setTimeout(closeChase, ms);
    if (G && G.on) G.hold = ms / 1000 - 0.15;
  }
  function showChase(d, live2) {
    if (!d) return;
    const when = d.today ? '오늘' : '누적'; const ms = live2 ? 1900 : 3000; const kind = live2 ? 'go thru' : 'go';
    if (d.i === 0) {
      const n = d.rows[1];
      bigChase(`${when} 1위!`, live2 ? '자리를 지켜라!' : '내가 일등이다냥!', n ? `${n.name}님이 ${won(d.me - n.score)} 뒤에` : '아직 혼자예요', n ? '방심하면 따라잡혀요' : '기록을 쭉쭉 올려 봐요', kind + ' top', ms, d.rows[0]);
    } else {
      const up = d.i > 0 ? d.rows[d.i - 1] : d.rows[d.rows.length - 1]; if (!up) return;
      const gap = Math.max(1, up.score - d.me + (up.score === d.me ? 1 : 0));
      bigChase(`${when} ${d.i > 0 ? d.i : d.rows.length}위`, `${up.name}님까지`, `${won(gap)}!`, d.i > 0 ? lounge && !d.today && d.i === 1 ? '역대 1위를 넘으면 500토큰!' : `지금 나는 ${d.i + 1}위` : '이번 판에 순위에 올라가 봐요', kind, ms, up);
    }
    sfx.chase();
  }
  // 장사 도중 윗사람 기록을 넘으면 바로 알려 줘요
  function checkPass(g) {
    const d = g.board; if (!d || !d.ahead || !d.ahead.length) return;
    let hit = null; while (d.ahead.length && d.me + g.money > d.ahead[0].score) hit = d.ahead.shift();
    if (hit) { bigChase('추월!', `${hit.name}님을`, '제쳤다!', `지금 ${d.today ? '오늘' : '누적'} ${d.ahead.length + 1}위`, 'go thru pass', 1500, hit); FX.party(70); sfx.cheer(); }
  }

  // ---------- 카드 ----------
  const show = (h) => { music(null); $('card').innerHTML = h; $('panel').hidden = false; $('panel').scrollTop = 0; };
  const recipes = () => `<div class="rec">${ALL.map((k) => {
    const m = MENU[k];
    if (k === 'whole' && !wholeOpen()) return `<div class="lock">${img(m.final, 'main')}<b>??? 케이크<em>지금까지 번 돈 ${man(WHOLE_AT)}이면 오픈!</em></b></div>`;
    return `<div${k === 'whole' ? ' class="long"' : ''}>${img(m.final, 'main')}<b>${m.name}<em>${won(m.price)}</em></b>${m.need.map((n) => img('ing-' + n)).join('')}${m.top ? `<s>굽고</s>${img('ing-strawberry')}` : ''}</div>`;
  }).join('')}</div>`;
  // 노멀·하드 고르기 (하드는 열리기 전까지 뿌옇게, 안 눌려요)
  const modePick = () => {
    const open = hardOpen(); const now = open ? mode : 'normal';
    return `<div class="mode" role="group" aria-label="난이도"><button id="mNormal" aria-pressed="${now === 'normal'}">노멀</button><button id="mHard" aria-pressed="${now === 'hard'}" ${open ? '' : 'disabled'}>${open ? '' : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>'}하드</button></div><p class="modeSay">${!open ? `한 판에 ${man(HARD_AT)} 벌면 하드 오픈!` : now === 'hard' ? '진상도 단골도 우르르! 손님이 급해요' : '편하게 즐기는 기본 모드'}</p>`;
  };
  function wirePick() {
    const box = $('pick'); if (!box) return;
    box.innerHTML = modePick();
    ['normal', 'hard'].forEach((m) => { $(m === 'hard' ? 'mHard' : 'mNormal').onclick = () => { setMode(m); sfx.tap(); wirePick(); }; });
  }
  function startCard() {
    show(`<div class="hero">${img('tuxedo-wait')}${img('chef', 'big')}${img('calico-wait')}</div><h1>고양이 빵집</h1>
      <p>3분 동안 돈을 최대한 많이 벌어요!</p>${lounge ? '<p class="token">오늘 랭킹 1위가 되면 <b>200토큰</b></p>' : ''}<div id="pick"></div>${recipes()}
      <p class="how">재료 담기 → 섞기 → 오븐 → <b>초록 칸</b>에서 꺼내서 손님 누르기</p>
      <button class="btn" id="go">장사 시작!</button><button class="btn sub" id="home">놀이터로</button>`);
    wirePick(); $('go').onclick = start; $('home').onclick = goHome;
  }
  const RULES = () => [
    ['장사', ['한 판은 <b>3분</b>이에요. 마지막 20초에는 서둘러요!', '재료를 잘못 섞으면 <b>망한 반죽</b>이 돼요. 버리기를 누르거나... 손님에게 줘도 돼요', '빵을 먼저 누르고 손님을 누르면 아무 빵이나 줄 수 있어요', '안 시킨 빵을 주면 손님의 참을성이 줄어요']],
    ['돈', ['빨리 주면 팁 <b>+1,000원</b>', '<b>5번 연속</b> 성공할 때마다 +3,000원', '<b>피크타임</b>에는 수입 2배', '탄 빵, 덜 익은 빵, 망한 반죽을 주면 환불', '딸기 없는 케이크는 <b>반값</b>이고 연속 기록이 끊겨요']],
    ['손님', ['<b>진상</b>이 오면 진상부터 줘야 해요. 잘 달래면 수고비 5,000원, 놓치면 벌금', `<b>단골 VIP</b>는 ${VIP_EVERY}번 연속 성공하면 와요. 2배로 내요`, '<b>턱시도 고양이</b>는 딸기케익만 먹어요', '<b>단체 주문</b>은 다 주면 +8,000원, <b>이것만 줘!</b> 손님은 +3,000원']],
    ['손님이 없을 때', [`<b>광고</b> ${man(AD_COST)}: 단골과 진상이 우르르! ${AD_TIME}초 동안 수입 ${AD_MULT}배`, `<b>호객</b> 무료: ${CLOWN_TIME}초 춤추면 평범한 손님들이 와요. 오븐은 계속 돌아가요`]],
    ['하드 모드', [`한 판에 <b>${man(HARD_AT)}</b>을 벌면 열려요`, '진상과 단골이 많이 오고, 손님이 더 빨리 화내요', `빵이 더 빨리 타고, 놓치면 벌금 ${won(MODES.hard.fine)}`, `${man(OVEN_COST)}을 내면 <b>오븐 한 대 더!</b> 그 판에서만 써요`]],
    ['초코 홀케이크', [`지금까지 번 돈이 <b>${man(WHOLE_AT)}</b>이면 열려요`, `오래 구워야 하지만 하나에 <b>${won(MENU.whole.price)}</b>! 단골이 자주 찾아요`]],
  ].map(([t, l]) => `<h3>${t}</h3><ul class="tips">${l.map((x) => `<li>${x}</li>`).join('')}</ul>`).join('');
  // 레시피·규칙 카드. tab: '레시피' 또는 '규칙', stop: 잠깐 멈춤 버튼으로 열었는지
  function pauseCard(stop, tab = 'recipe') {
    if (!G || !G.on || G.paused) return;
    G.paused = true;
    show(`${stop ? '<h2>잠깐 멈췄어요</h2>' : ''}<div class="mode tabs"><button id="tRecipe">레시피</button><button id="tRule">규칙</button></div><div id="tabBox"></div>
      <div class="foot"><button class="btn" id="go">계속하기</button>${stop ? '<div class="two"><button class="btn sub" id="music2"></button><button class="btn sub" id="mute2"></button></div><button class="btn sub" id="quit">장사 끝내기</button>' : ''}</div>`);
    const turn = (t) => { $('tRecipe').setAttribute('aria-pressed', t === 'recipe'); $('tRule').setAttribute('aria-pressed', t === 'rule'); $('tabBox').className = t; $('tabBox').innerHTML = t === 'rule' ? RULES() : `${recipes()}<p>재료 담기 → 섞기 → 오븐 → 초록 칸에서 꺼내기</p>`; $('tabBox').scrollTop = 0; };
    $('tRecipe').onclick = () => turn('recipe'); $('tRule').onclick = () => turn('rule'); turn(tab);
    $('go').onclick = resume;
    if (stop) { $('quit').onclick = closeCard; $('mute2').onclick = toggleMute; $('music2').onclick = toggleMusic; drawMute(); }
  }
  // ---------- 새로 열린 것 알리기 ----------
  // 볼 소식이 있으면 창을 띄우고 true. after(고른 뒤 할 일)
  function news(after) {
    const hardNew = hardOpen() && !(save.seen & 1); const wholeNew = wholeOpen() && !(save.seen & 2);
    if (!hardNew && !wholeNew) return false;
    const el = $('news'); const close = () => { el.hidden = true; wirePick(); refreshNotes(); };
    if (wholeNew) {
      el.innerHTML = `<div class="card"><div class="hero">${img('whole-done', 'big')}</div><h2>초코 홀케이크 오픈!</h2><div class="total small">하나에 ${won(MENU.whole.price)}</div><p>이제 손님들이 홀케이크를 찾아요.<br>오래 구워지니까 미리 준비해요!</p><div class="needs">${MENU.whole.need.map((n) => img('ing-' + n)).join('')}<s>굽고</s>${img('ing-strawberry')}</div><div class="tapme"><button class="btn" id="nGo">좋아, 팔아 보자!</button><img src="./img/point.svg" alt=""></div></div>`;
      $('nGo').onclick = () => { markSeen(2); close(); if (!news(after)) after(); };
    } else {
      el.innerHTML = `<div class="card hardcard"><div class="hero">${img('gray-angry')}${img('chef', 'big')}${img('white-happy')}</div><h2>하드 모드 오픈!</h2><p>진상과 단골이 우르르 몰려와요.<br>손님은 급하지만 <b>더 크게</b> 벌 수 있어요!<br>${man(OVEN_COST)}이면 오븐도 한 대 더!</p><div class="tapme"><button class="btn" id="nGo">하드 도전!</button><img src="./img/point.svg" alt=""></div><button class="btn sub" id="nNo">노멀로 할래요</button></div>`;
      $('nGo').onclick = () => { markSeen(1); setMode('hard'); close(); start(); };
      $('nNo').onclick = () => { markSeen(1); setMode('normal'); close(); after(); };
    }
    el.hidden = false; FX.party(80); sfx.vip(); return true;
  }
  // '홀케이크 오픈까지 00만원!' 잠깐 띄우기
  let goalT = 0;
  function goal() {
    if (wholeOpen()) return;
    const el = $('goal'); el.hidden = true; void el.offsetWidth;
    el.innerHTML = `${img('whole-done')}<span>홀케이크 오픈까지<b>${man(WHOLE_AT - save.lifetime)}!</b><i><u style="width:${Math.max(3, (save.lifetime / WHOLE_AT) * 100)}%"></u></i></span>`;
    el.hidden = false; clearTimeout(goalT); goalT = setTimeout(() => { el.hidden = true; }, 3400);
  }
  const quiet = (g, f) => { const t = setInterval(() => { if (G !== g || g.left) clearInterval(t); else if ($('chase').hidden) { clearInterval(t); f(); } }, 200); }; // 추격 화면이 끝난 뒤에
  const refreshNotes = () => { const n = $('noteL'); if (n) n.innerHTML = noteRecipe(); };
  const stats = (g) => `<div class="stats"><div><b>${g.sold}</b>판 빵</div><div><b>${g.lost}</b>놓친 손님</div><div><b>${g.bestCombo}</b>최고 연속</div></div>`;
  // 장사를 일찍 끝내기: 어느 버튼을 눌러도 지금까지 번 돈이 기록돼요
  function closeCard() {
    if (!G || !G.on) return;
    G.paused = true;
    show(`<button class="x" id="back" aria-label="닫고 계속 팔기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="hero">${img('chef', 'big')}</div><h2>오늘 장사 끝!</h2><div class="total">${won(G.money)}</div>${stats(G)}
      <div id="pick"></div><button class="btn" id="go">한 판 더</button><button class="btn sub" id="fin">게임 끝내기</button>`);
    const g = G;
    const close = () => { if (!g.on) return false; g.on = false; music(null); cancelAnimationFrame(raf); saving = finishSave(g.money); return true; }; const saving0 = Promise.race([ready, new Promise((ok) => setTimeout(ok, 2500))]);
    wirePick(); $('back').onclick = resume;
    $('go').onclick = () => { if (close()) saving0.then(() => { if (!news(start)) start(); }); };
    $('fin').onclick = () => { if (close()) { clearStage(); $('hud').hidden = true; leaveGame(); } };
  }
  // 기록이 다 저장된 뒤에 나가요
  let saving = Promise.resolve();
  async function leaveGame() {
    const b = $('fin'); if (b) { b.disabled = true; b.textContent = '기록 저장 중...'; }
    await Promise.race([saving.catch(() => {}), new Promise((ok) => setTimeout(ok, 6000))]);
    goHome();
  }
  function resume() { $('panel').hidden = true; G.paused = false; G.last = performance.now(); }
  function goHome() { if (window.MiniHub && window.MiniHub.exit) window.MiniHub.exit(); else startCard(); }
  function clearStage() {
    $('customers').innerHTML = ''; $('fx').innerHTML = ''; FX.clear(); closeChase(); ['banner', 'toast', 'ad', 'wind', 'smoke', 'smoke2', 'gauge', 'gauge2', 'queue', 'hand1', 'hand2', 'hand3', 'oven2', 'buyOven'].forEach((i) => { $(i).hidden = true; });
    $('stage').classList.remove('peak', 'hardmode'); $('hud').classList.remove('hurry', 'hardmode'); street(false);
  }
  function start() {
    clearStage(); G = fresh(); $('panel').hidden = true; $('news').hidden = true; $('goal').hidden = true; refreshNotes(); $('hud').hidden = false; fit();
    drawBowl(); drawRack(); draw(); sfx.peak(); banner(G.hard ? '하드 모드! 어서오세요!' : '어서오세요!', 1100);
    G.last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    const g = G;
    saving.catch(() => {}).then(board).then((d) => {
      if (!d || G !== g || !g.on) return;
      d.ahead = (d.i >= 0 ? d.rows.slice(0, d.i) : d.rows.slice()).reverse(); g.board = d; // 가까운 사람부터
      if (PLAY - g.t < 5 && !g.paused) showChase(d, true);
    }).catch(() => {});
  }
  function end() {
    const g = G; g.on = false; cancelAnimationFrame(raf); draw(); sfx.peak();
    const first = save.best; clearStage(); $('hud').hidden = true;
    const record = g.money > first && g.money > 0;
    show(`<div class="hero">${img(g.money >= 60 ? 'chef' : 'chef-panic', 'big')}</div><h2>${record ? '내 최고 기록!' : '오늘 장사 끝!'}</h2>
      <div class="total">${won(g.money)}</div>
      ${stats(g)}
      <p id="saved">기록 저장 중...</p><div id="pick"></div><button class="btn" id="go">한 판 더</button><button class="btn sub" id="fin">게임 끝내기</button>`);
    wirePick(); $('go').onclick = () => { if (!news(start)) start(); }; $('fin').onclick = () => { g.left = true; $('goal').hidden = true; leaveGame(); };
    FX.party(record ? 150 : 90); sfx.cheer();
    saving = finishSave(g.money);
    saving.then(board).then((d) => { if (G === g && !$('panel').hidden) showChase(d, false); }).catch(() => {}).then(() => { if (!g.left) quiet(g, () => { refreshNotes(); if (!news(() => {})) goal(); }); });
    saving.then(() => { wirePick(); const e = $('saved'); if (e) e.innerHTML = `내 최고 ${won(save.best)}<br>지금까지 번 돈 ${won(save.lifetime)}`; });
  }

  // ---------- 버튼 연결 ----------
  const on = (el, f) => { el.addEventListener('pointerdown', (e) => { e.preventDefault(); f(); }); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); };
  INGS.forEach(([n, ko], i) => {
    const b = document.createElement('button'); b.style.left = i * 180 + 'px'; b.setAttribute('aria-label', ko); b.dataset.n = n;
    b.innerHTML = [[1392, 100, 8], [1438, 112, 4], [1486, 124, 0]].map(([y, w, o]) => `<img src="${src('ing-' + n)}" alt="" style="left:${90 - w / 2 - (i - 2) * o}px;top:${y - 0.9 * w - 1306}px;width:${w}px;height:${w}px">`).join('');
    on(b, () => tapIng(i)); $('shelf').append(b);
  });
  for (let i = 0; i < 4; i += 1) { const b = document.createElement('button'); b.className = 'slot'; on(b, () => tapRack(i)); $('rack').append(b); }
  $('adBtn').lastElementChild.innerHTML = `광고<small>(${AD_COST / 10}만원)</small>`;
  // 더 들인 오븐, 오븐 사기, 소식 창, 레시피·규칙 버튼
  const put = (tag, id, html, before, label) => { const e = document.createElement(tag); e.id = id; e.hidden = true; e.innerHTML = html; if (label) e.setAttribute('aria-label', label); before.parentNode.insertBefore(e, before); return e; };
  put('button', 'oven2', `<img src="${src('oven-off')}" alt=""><span class="pill" hidden></span>`, $('trash'), '두 번째 오븐');
  put('div', 'gauge2', '<i class="ok"></i><i class="bad"></i><b></b>', $('trash')); put('div', 'smoke2', `<img src="${src('smoke-black')}" alt="">`, $('trash'));
  put('button', 'buyOven', `<img src="${src('oven-off')}" alt=""><span>오븐 한 대 더<b>${man(OVEN_COST)}</b></span>`, $('trash'), '오븐 한 대 더 사기');
  put('section', 'news', '', $('chase')).className = 'wrap'; put('div', 'goal', '', $('chase')).setAttribute('role', 'status');
  { const b = $('book'); const w = document.createElement('div'); w.id = 'books'; b.replaceWith(w); w.innerHTML = '<button id="book" class="door">레시피</button><button id="ruleBtn" class="door">규칙</button>'; }
  ['hand1', 'hand2', 'hand3'].forEach((id) => { if ($(id)) return; const i = document.createElement('img'); i.id = id; i.className = 'hand'; i.src = './img/point.svg'; i.alt = ''; i.hidden = true; $('stage').insertBefore(i, $('fx')); });
  FX.attach($('spark')); $('chase').addEventListener('pointerdown', () => { if (performance.now() - chaseAt > 600) closeChase(); }); // 누르면 바로 넘어가요
  on($('mixer'), tapMixer); on($('oven'), () => tapOven(0)); on($('oven2'), () => tapOven(1)); on($('buyOven'), buyOven); on($('trash'), tapTrash); on($('adBtn'), tapAd); on($('clownBtn'), tapClown);
  on($('book'), () => { if (live()) pauseCard(false, 'recipe'); }); on($('ruleBtn'), () => { if (live()) pauseCard(false, 'rule'); });
  $('pause').onclick = () => pauseCard(true);
  $('close').onclick = closeCard;
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseCard(true); });
  // ---------- 화면 확대 막기 (두 번 톡톡, 두 손가락 벌리기) ----------
  const hard = { passive: false };
  const stopZoom = (e) => { if (e.cancelable) e.preventDefault(); };
  ['stage', 'sky'].forEach((i) => $(i).addEventListener('touchstart', stopZoom, hard)); // 게임판은 누르는 순간 바로 반응해서 이렇게 막아도 괜찮아요
  ['gesturestart', 'gesturechange', 'dblclick'].forEach((n) => document.addEventListener(n, stopZoom, hard));
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stopZoom(e); }, hard);
  let tapT = 0; let tapX = 0; let tapY = 0;
  document.addEventListener('touchstart', (e) => { tapX = e.touches[0].clientX; tapY = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', (e) => { // 카드와 위쪽 버튼: 빠른 두 번째 톡은 확대 대신 버튼 누르기로만
    if (ac && ac.state === 'suspended') ac.resume();
    const quick = e.timeStamp - tapT < 400; tapT = e.timeStamp;
    if (!quick || e.target.closest('#stage,#sky,#chase')) return;
    stopZoom(e);
    const p = e.changedTouches[0]; const b = e.target.closest('button');
    if (b && !b.disabled && Math.hypot(p.clientX - tapX, p.clientY - tapY) < 12) b.click();
  }, hard);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  // 그림 미리 받아 두기 (처음 바뀔 때 깜빡이지 않게)
  [...CATS.flatMap((c) => ['wait', 'happy', 'angry'].map((f) => `${c}-${f}`)), 'sunglasses', ...ALL.flatMap((k) => [`${MENU[k].art}-raw`, `${MENU[k].art}-burnt`, MENU[k].final]), 'cake-sponge', 'whole-sponge', 'dough', 'dough-choco', 'mixer-on', 'mixer-ready', 'oven-on', 'oven-burn', 'chef-back-work', 'chef-back-panic', 'chef-clown', 'chef-panic', 'street'].forEach((n) => { new Image().src = src(n); });
  ['coin', 'crown', 'dough-fail', 'swirl', 'say-americano'].forEach((n) => { new Image().src = `./img/${n}.svg`; });
  fit(); startCard();
  ready.then(() => { if (G || $('panel').hidden) return; startCard(); refreshNotes(); if (!news(() => {}) && save.plays > 0) goal(); });
})();
