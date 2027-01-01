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
  const INGS = [['flour', '밀가루'], ['milk', '우유'], ['butter', '버터'], ['choco', '초코칩'], ['strawberry', '딸기']];
  const MENU = {
    butter: { name: '버터쿠키', need: ['flour', 'butter'], bake: 2.9, price: 4, art: 'butter-cookie', final: 'butter-cookie-done' },
    choco: { name: '초코칩쿠키', need: ['flour', 'butter', 'choco'], bake: 3.2, price: 4, art: 'choco-cookie', final: 'choco-cookie-done' },
    muffin: { name: '머핀', need: ['flour', 'milk'], bake: 3.5, price: 6, art: 'muffin', final: 'muffin-done' },
    cake: { name: '딸기케익', need: ['flour', 'milk', 'butter'], bake: 4.2, price: 8, art: 'cake', final: 'cake-done' },
  };
  const KINDS = Object.keys(MENU);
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
  const BY_KEY = Object.fromEntries(KINDS.map((k) => [keyOf(MENU[k].need), k]));

  // ---------- 저장 (예전 3D 버전의 누적 수입을 이어받아요) ----------
  const LS = ID + '_state';
  let cloud = false;
  let save = { lifetime: 0, best: 0, plays: 0 };
  // 돈은 1 = 1,000원으로 계산하고, 화면에는 원으로 보여 줘요 (랭킹 점수 단위는 '천원')
  const won = (n) => `${(n * 1000).toLocaleString('ko-KR')}원`;
  const num = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  const readSave = (r) => { if (r && typeof r === 'object') save = { lifetime: num(r.lifetime), best: num(r.best), plays: num(r.plays) }; };
  const ready = (async () => {
    try { readSave(JSON.parse(localStorage.getItem(LS))); } catch (e) { /* 저장값 없음 */ }
    const hub = window.MiniHub;
    if (!hub) return;
    try {
      const p = await hub.init(ID);
      if (!p || !p.id || p.id === 'offline') return;
      const r = await hub.load();
      save = { lifetime: 0, best: 0, plays: 0 };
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
        n.innerHTML = side === 'L' ? `<h3>레시피</h3>${recipes()}<p>재료 담기 → 섞기 → 오븐 → 초록 칸에서 꺼내기</p>` : `<h3>손님 안내</h3>${guide()}`;
        document.body.insertBefore(w, $('stage')); document.body.insertBefore(n, $('hud'));
      }
      w.hidden = left < 6; if (!w.hidden && !w.firstChild) w.innerHTML = img(side === 'L' ? 'wing-left' : 'wing-right');
      w.style.transform = `translate(${left + (side === 'L' ? -1125 : 900) * s}px,${top}px) scale(${s})`;
      n.hidden = left < 236; n.style[side === 'L' ? 'left' : 'right'] = `${(left - Math.min(310, left - 36)) / 2}px`; n.style.width = `${Math.min(310, left - 36)}px`;
    });
  }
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
    on: true, paused: false, t: PLAY, last: 0, money: 0, combo: 0, bestCombo: 0,
    bowl: [], mix: null, dough: null, oven: null, rack: [null, null, null, null], sel: -1,
    cust: [null, null, null], spawn: 0.7, empty: 0, peak: 0, mult: 2, clown: 0, crowd: 0, ads: 0, vip: 0, rich: [], hold: 0, lastCall: false, count: 6,
    peaks: [rnd(38, 62), rnd(100, 135)], lulls: [rnd(24, 32), rnd(74, 88), rnd(138, 146)], lull: 0,
    sold: 0, lost: 0, burnt: 0, n: 0,
  });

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
      if (r < 0.16 + late * 0.06 && !boss()) type = 'rude';
      else if (r < 0.3 + late * 0.06) type = 'picky';
      else if (r < 0.4 + late * 0.08 && !G.cust.some((c) => c && c.type === 'group')) type = 'group';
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
    const wait = rnd(...TYPE[type].wait) * (1 - late * 0.12);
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
      if (G.oven) { toast('오븐이 아직 차 있어요'); return; }
      fly(G.dough === 'choco' ? 'dough-choco' : 'dough', 130, 960, 750, 950);
      G.oven = { k: G.dough, t: 0, at: performance.now(), rang: false, burnt: false }; G.dough = null; sfx.door(); drawBowl(); return;
    }
    if (!G.bowl.length) { toast('아래에서 재료를 골라 담아요'); return; }
    G.mix = { t: MIX, k: BY_KEY[keyOf(G.bowl)] || 'fail' }; sfx.mix();
  }
  function tapOven() {
    if (!live()) return;
    const o = G.oven;
    if (!o) { if (G.dough) tapMixer(); else toast('오븐이 비어 있어요'); return; }
    if (performance.now() - o.at < 500) return; // 두 번 눌림 방지
    const s = G.rack.indexOf(null);
    if (s < 0) { toast('접시가 꽉 찼어요!'); return; }
    const b = MENU[o.k].bake;
    const q = o.t < b ? 'raw' : o.t > b + OK_TIME ? 'burnt' : o.k === 'cake' ? 'sponge' : 'ok';
    if (q === 'burnt') G.burnt += 1;
    G.rack[s] = { k: o.k, q }; G.oven = null;
    fly(artOf(G.rack[s]), 750, 950, 346 + s * 99, 820);
    if (q === 'raw') sfx.bad(); else if (q === 'burnt') { sfx.trash(); FX.trash(750, 930); } else { sfx.fresh(); setTimeout(() => FX.fresh(346 + s * 99, 820), 250); }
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
    const g = G; const o = g.oven;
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
    else if (g.dough) pill(mp, `${MENU[g.dough].name} 굽기`, g.oven ? '' : 'go'); else if (g.bowl.length) pill(mp, '섞기', 'go'); else pill(mp, '');
    // 오븐
    const b = o ? MENU[o.k].bake : 0; const burn = !!o && o.t > b + OK_TIME; const done = !!o && !burn && o.t >= b;
    setImg($('oven').firstElementChild, !o ? 'oven-off' : burn ? 'oven-burn' : 'oven-on');
    $('oven').classList.toggle('burn', burn); $('smoke').hidden = !burn;
    pill($('oven').lastElementChild, burn ? '탄다 타!' : done ? '꺼내기!' : '', burn ? 'red go' : 'go');
    $('gauge').hidden = !o;
    if (o) {
      const full = b + OK_TIME + 1.2; const gg = $('gauge').children;
      gg[0].style.left = `${(b / full) * 100}%`; gg[0].style.width = `${(OK_TIME / full) * 100}%`; gg[1].style.width = `${(1.2 / full) * 100}%`;
      gg[2].style.left = `${Math.min(97, (o.t / full) * 100)}%`;
    }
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
      c.el.classList.toggle('wait', !!jam && c !== jam); c.barEl.classList.toggle('low', r < 0.3); c.barEl.classList.toggle('mid', r >= 0.3 && r < 0.6); face(c, r < 0.3 ? 'angry' : 'wait');
      const s = g.sel >= 0 ? g.rack[g.sel] : null; c.el.classList.toggle('can', !!s && (!s.k || c.want.some((w) => !w.done && w.k === s.k)));
    });
  }

  // ---------- 매 순간 ----------
  function step(dt) {
    const g = G; g.t -= dt; const past = PLAY - g.t;
    if (g.mix && g.clown <= 0) { g.mix.t -= dt; if (g.mix.t <= 0) { g.dough = g.mix.k; g.mix = null; g.bowl = []; if (g.dough === 'fail') { sfx.fart(); FX.stink(110, 940); toast('레시피가 틀렸어요!'); } else { sfx.doughOk(); FX.doughOk(110, 930); } drawBowl(); } else { if (Math.random() < 0.5) FX.mixing(110, 940); drawBowl(); } }
    if (!g.lastCall && g.t <= LAST_CALL) { g.lastCall = true; banner('곧 문 닫아요! 서둘러요!', 1900); sfx.alarm(); flash('rgba(240,50,60,.45)'); quake(); }
    if (g.t <= g.count - 1) { g.count = Math.ceil(g.t); if (g.count > 0) sfx.tick(g.count); } // 5, 4, 3, 2, 1
    const o = g.oven; let burn = false;
    if (o) {
      o.t += dt; const b = MENU[o.k].bake;
      if (!o.rang && o.t >= b) { o.rang = true; sfx.ding(); FX.ready(750, 940); }
      burn = o.t > b + OK_TIME;
      if (burn && !o.burnt) { o.burnt = true; sfx.poof(); sfx.alarm(); FX.smokeOut(750, 900); quake(true); banner('오븐이 타고 있어요!', 1400); g.cust.forEach((c) => { if (c && !c.gone) setTimeout(() => float(cx(c), 640, '콜록!', true), rnd(700, 1500)); }); }
      if (burn && Math.random() < dt * 9) FX.smoulder(750, 830);
    }
    g.peak = Math.max(0, g.peak - dt);
    if (g.clown > 0) { g.clown -= dt; if (g.clown <= 0) { g.clown = 0; street(false); crowd(); banner('손님이 몰려와요!', 1500); } }
    if (g.peaks.length && past >= g.peaks[0]) { g.peaks.shift(); startPeak(PEAK_TIME, '피크타임! 수입 2배'); }
    if (g.lulls.length && past >= g.lulls[0] && g.peak <= 0 && !g.crowd) { g.lulls.shift(); g.lull = 34; } // 한산한 시간: 가게가 비고 6초 지나면 끝
    g.lull = Math.max(0, g.lull - dt);
    // 손님 기다림 (탄 냄새가 나면 1.7배 빨리 화나요)
    const jam = boss(); // 진상 때문에 못 받는 동안 다른 손님은 천천히 지쳐요
    g.cust.forEach((c) => { if (!c || c.gone) return; c.left -= dt * (burn ? 1.7 : 1) * (jam && c !== jam ? 0.5 : 1); mutter(c, dt); if (c.left <= 0) angryLeave(c, '장사 그딴식으로<br>하지마!', 1); });
    g.empty = g.cust.some(Boolean) ? 0 : g.empty + dt;
    if (g.lull > 0 && g.empty > 8) { g.lull = 0; g.spawn = 0; }
    if ((g.lull <= 0 || g.vip) && g.t > 6 && g.clown <= 0) {
      g.spawn -= dt;
      if (g.spawn <= 0) {
        const free = [0, 1, 2].filter((i) => !g.cust[i]);
        if (free.length) { newCustomer(pick(free)); if (g.crowd) g.crowd -= 1; g.spawn = g.crowd ? rnd(0.5, 1) : g.peak > 0 ? rnd(1, 2.2) : rnd(5.2, 8.2) - (past / PLAY) * 1.6; } else g.spawn = g.crowd ? 0.3 : 0.8;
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
      bigChase(`${when} ${d.i > 0 ? d.i : d.rows.length}위`, `${up.name}님까지`, `${won(gap)}!`, d.i > 0 ? `지금 나는 ${d.i + 1}위` : '이번 판에 순위에 올라가 봐요', kind, ms, up);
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
  const recipes = () => `<div class="rec">${KINDS.map((k) => {
    const m = MENU[k];
    return `<div>${img(m.final, 'main')}<b>${m.name}<em>${won(m.price)}</em></b>${m.need.map((n) => img('ing-' + n)).join('')}${k === 'cake' ? `<s>굽고</s>${img('ing-strawberry')}` : ''}</div>`;
  }).join('')}</div>`;
  function startCard() {
    show(`<div class="hero">${img('tuxedo-wait')}${img('chef', 'big')}${img('calico-wait')}</div><h1>고양이 빵집</h1>
      <p>3분 동안 돈을 최대한 많이 벌어요!</p>${recipes()}
      <ul class="tips"><li>재료를 담고 <b>섞기</b>, 오븐에 넣고 <b>초록 칸</b>에서 꺼내요</li><li>손님을 누르면 맞는 빵을 건네요</li><li>탄 빵이나 덜 익은 빵을 주면 환불해야 해요</li></ul>
      <button class="btn" id="go">장사 시작!</button><button class="btn sub" id="home">놀이터로</button>`);
    $('go').onclick = start; $('home').onclick = goHome;
  }
  function pauseCard(book) {
    if (!G || !G.on || G.paused) return;
    G.paused = true;
    show(`<h2>${book ? '레시피' : '잠깐 멈췄어요'}</h2>${recipes()}<ul class="tips"><li>재료를 잘못 섞으면 <b>망한 반죽</b>이 돼요. 버리기를 누르거나... 손님에게 줘도 돼요</li><li>빵을 누르고 <b>손님</b>을 누르면 뭐든 줄 수 있어요. 딸기 없는 케익은 반값!</li><li>가게가 <b>텅 비었을 때</b> 손님을 모을 수 있어요</li><li><b>광고</b>: 5만 원을 내면 <b>단골 VIP와 진상</b>이 우르르! 25초 동안 수입 3배라 제대로 팔면 대박</li><li><b>호객</b>: 무료! 거리에서 6초 동안 춤추면 평범한 손님들이 와요. 오븐은 계속 돌아가요</li><li><b>진상 손님</b>이 오면 진상부터 줘야 해요! 잘 달래면 수고비 5,000원, 놓치면 벌금</li><li><b>10번 연속 성공</b>하면 단골 VIP가 와서 2배로 내요</li><li><b>턱시도 고양이</b>는 딸기케익만 먹어요</li></ul>
      <button class="btn" id="go">계속하기</button>${book ? '' : '<div class="two"><button class="btn sub" id="music2"></button><button class="btn sub" id="mute2"></button></div><button class="btn sub" id="quit">장사 끝내기</button>'}`);
    $('go').onclick = resume;
    if (!book) { $('quit').onclick = closeCard; $('mute2').onclick = toggleMute; $('music2').onclick = toggleMusic; drawMute(); }
  }
  const stats = (g) => `<div class="stats"><div><b>${g.sold}</b>판 빵</div><div><b>${g.lost}</b>놓친 손님</div><div><b>${g.bestCombo}</b>최고 연속</div></div>`;
  // 장사를 일찍 끝내기: 어느 버튼을 눌러도 지금까지 번 돈이 기록돼요
  function closeCard() {
    if (!G || !G.on) return;
    G.paused = true;
    show(`<button class="x" id="back" aria-label="닫고 계속 팔기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="hero">${img('chef', 'big')}</div><h2>오늘 장사 끝!</h2><div class="total">${won(G.money)}</div>${stats(G)}
      <button class="btn" id="go">한 판 더</button><button class="btn sub" id="fin">게임 끝내기</button>`);
    const g = G;
    const close = () => { if (!g.on) return false; g.on = false; music(null); cancelAnimationFrame(raf); saving = finishSave(g.money); return true; };
    $('back').onclick = resume;
    $('go').onclick = () => { if (close()) start(); };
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
    $('customers').innerHTML = ''; $('fx').innerHTML = ''; FX.clear(); closeChase(); ['banner', 'toast', 'ad', 'wind', 'smoke', 'gauge', 'queue', 'hand1', 'hand2'].forEach((i) => { $(i).hidden = true; });
    $('stage').classList.remove('peak'); $('hud').classList.remove('hurry'); street(false);
  }
  function start() {
    clearStage(); G = fresh(); $('panel').hidden = true; $('hud').hidden = false; fit();
    drawBowl(); drawRack(); draw(); sfx.peak(); banner('어서오세요!', 1100);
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
      <p id="saved">기록 저장 중...</p><button class="btn" id="go">한 판 더</button><button class="btn sub" id="fin">게임 끝내기</button>`);
    $('go').onclick = start; $('fin').onclick = leaveGame;
    FX.party(record ? 150 : 90); sfx.cheer();
    saving = finishSave(g.money);
    saving.then(board).then((d) => { if (G === g && !$('panel').hidden) showChase(d, false); }).catch(() => {});
    saving.then(() => { const e = $('saved'); if (e) e.innerHTML = `내 최고 ${won(save.best)}<br>지금까지 번 돈 ${won(save.lifetime)}`; });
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
  ['hand1', 'hand2'].forEach((id) => { if ($(id)) return; const i = document.createElement('img'); i.id = id; i.className = 'hand'; i.src = './img/point.svg'; i.alt = ''; i.hidden = true; $('stage').insertBefore(i, $('fx')); });
  FX.attach($('spark')); $('chase').addEventListener('pointerdown', () => { if (performance.now() - chaseAt > 600) closeChase(); }); // 누르면 바로 넘어가요
  on($('mixer'), tapMixer); on($('oven'), tapOven); on($('trash'), tapTrash); on($('adBtn'), tapAd); on($('clownBtn'), tapClown);
  on($('book'), () => { if (live()) pauseCard(true); });
  $('pause').onclick = () => pauseCard(false);
  $('close').onclick = closeCard;
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseCard(false); });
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
  [...CATS.flatMap((c) => ['wait', 'happy', 'angry'].map((f) => `${c}-${f}`)), 'sunglasses', ...KINDS.flatMap((k) => [`${MENU[k].art}-raw`, `${MENU[k].art}-burnt`, MENU[k].final]), 'cake-sponge', 'dough', 'dough-choco', 'mixer-on', 'mixer-ready', 'oven-on', 'oven-burn', 'chef-back-work', 'chef-back-panic', 'chef-clown', 'chef-panic', 'street'].forEach((n) => { new Image().src = src(n); });
  ['coin', 'crown', 'dough-fail', 'swirl', 'say-americano'].forEach((n) => { new Image().src = `./img/${n}.svg`; });
  fit(); startCard();
})();
