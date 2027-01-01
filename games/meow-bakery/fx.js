// 고양이 빵집 효과 담당: 반짝이, 연기, 하트, 색종이를 캔버스 한 장에 그려요
window.BakeryFx = (() => {
  const TAU = Math.PI * 2;
  const MAX = 280;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const K = 0.7; // 그림판(900x1600)보다 조금 작게 그려서 휴대폰에서도 가볍게
  let cv = null; let cx = null; let list = []; let raf = 0; let last = 0; let puffs = {};

  function attach(el) { cv = el; cv.width = 900 * K; cv.height = 1600 * K; cx = cv.getContext('2d'); }
  function puff(color) { // 몽글몽글한 연기 한 덩어리
    if (puffs[color]) return puffs[color];
    const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d');
    const lobes = [[100, 112, 58], [56, 122, 38], [146, 122, 40], [76, 78, 42], [126, 74, 44]];
    const all = () => { g.beginPath(); lobes.forEach(([x, y, r]) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); }); };
    g.filter = 'blur(3px)'; g.fillStyle = color; all(); g.fill(); g.filter = 'none'; // 사파리는 흐림 없이도 괜찮아요
    g.globalCompositeOperation = 'source-atop';
    const q = g.createLinearGradient(0, 30, 0, 170); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(0.5, 'rgba(255,255,255,.08)'); q.addColorStop(1, 'rgba(70,60,85,.2)');
    g.fillStyle = q; g.fillRect(0, 0, 200, 200);
    puffs[color] = c; return c;
  }
  const shapes = {
    dot() { cx.beginPath(); cx.arc(0, 0, 1, 0, TAU); cx.fill(); },
    star() { cx.beginPath(); for (let i = 0; i < 8; i += 1) { const r = i % 2 ? 0.3 : 1; cx.lineTo(Math.cos(i * TAU / 8) * r, Math.sin(i * TAU / 8) * r); } cx.closePath(); cx.fill(); },
    heart() { cx.beginPath(); cx.moveTo(0, 0.9); cx.bezierCurveTo(-1.5, -0.1, -0.9, -1.2, 0, -0.5); cx.bezierCurveTo(0.9, -1.2, 1.5, -0.1, 0, 0.9); cx.fill(); },
    paper() { cx.fillRect(-0.9, -0.5, 1.8, 1); },
    drop() { cx.beginPath(); cx.moveTo(0, -1.2); cx.quadraticCurveTo(1, 0.1, 0, 0.9); cx.quadraticCurveTo(-1, 0.1, 0, -1.2); cx.fill(); },
    ring(p) { cx.lineWidth = 0.16 * (1 - p.k) + 0.03; cx.strokeStyle = p.color; cx.beginPath(); cx.arc(0, 0, 1, 0, TAU); cx.stroke(); },
    smoke(p) { cx.drawImage(puff(p.color), -1, -1, 2, 2); },
  };
  function add(p) {
    if (!cx || calm.matches) return;
    if (list.length >= MAX) list.shift();
    list.push({ x: 450, y: 800, vx: 0, vy: 0, g: 0, drag: 0, size: 12, grow: 0, life: 0.8, age: 0, delay: 0, rot: 0, spin: 0, alpha: 1, fadeIn: 0, color: '#fff', shape: 'dot', flip: 0, ...p });
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  }
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    cx.setTransform(K, 0, 0, K, 0, 0); cx.clearRect(0, 0, 900, 1600);
    list = list.filter((p) => {
      if (p.delay > 0) { p.delay -= dt; return true; }
      p.age += dt; if (p.age >= p.life) return false;
      p.k = p.age / p.life; p.vy += p.g * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt; p.size += p.grow * dt;
      const a = p.alpha * (p.fadeIn && p.age < p.fadeIn ? p.age / p.fadeIn : 1) * (p.k > 0.6 ? (1 - p.k) / 0.4 : 1);
      cx.save(); cx.globalAlpha = Math.max(0, a); cx.translate(p.x, p.y); cx.rotate(p.rot);
      const s = Math.max(0.1, p.size); cx.scale(p.flip ? s * Math.cos(p.age * p.flip) : s, s); cx.fillStyle = p.color; shapes[p.shape](p); cx.restore();
      return true;
    });
    if (list.length) raf = requestAnimationFrame(loop); else { raf = 0; cx.clearRect(0, 0, 900, 1600); }
  }
  // 한 점에서 사방으로 터뜨리기
  function burst(x, y, n, colors, o = {}) {
    for (let i = 0; i < n; i += 1) {
      const a = o.up ? rnd(-Math.PI * 0.9, -Math.PI * 0.1) : rnd(0, TAU); const v = rnd(0.35, 1) * (o.speed || 420);
      add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? 500, drag: 1.6, size: rnd(0.6, 1.2) * (o.size || 14), life: rnd(0.6, 1.1) * (o.life || 0.8), color: pick(colors), shape: o.shape ? pick([].concat(o.shape)) : 'star', rot: rnd(0, TAU), spin: rnd(-7, 7), flip: o.flip || 0, delay: o.spread ? rnd(0, o.spread) : 0 });
    }
  }
  const ring = (x, y, color, r = 150, life = 0.45) => add({ x, y, size: 10, grow: r / life, life, color, shape: 'ring' });
  const GOLD = ['#FFE45C', '#FFC021', '#FFF6B8', '#FFFFFF'];
  const PARTY = ['#FF7B9C', '#FFD84D', '#6CCB8B', '#7CC4F0', '#C79BF2', '#FFFFFF'];

  return {
    attach,
    clear() { list = []; },
    tap: (x, y) => ring(x, y, '#FFFFFF', 70, 0.3),
    // 재료마다 다르게 튀어요
    ing(n, x, y) {
      if (n === 'flour') for (let i = 0; i < 8; i += 1) add({ x: x + rnd(-30, 30), y: y + rnd(-10, 10), vx: rnd(-90, 90), vy: rnd(-130, -20), drag: 2, size: rnd(26, 46), grow: 46, life: rnd(0.5, 0.9), color: '#FFF3DC', shape: 'smoke', alpha: 0.85, spin: rnd(-1, 1) });
      else if (n === 'milk') burst(x, y, 12, ['#FFFFFF', '#DDF2FF', '#AEE0FF'], { shape: 'drop', up: true, size: 13, speed: 460, g: 1100 });
      else if (n === 'butter') burst(x, y, 10, ['#FFE878', '#FFD23A', '#FFF6C0'], { shape: 'paper', up: true, size: 12, speed: 400, g: 1000 });
      else if (n === 'choco') burst(x, y, 14, ['#6A3C28', '#8A5238', '#3E2016'], { shape: 'dot', up: true, size: 8, speed: 440, g: 1100 });
      else burst(x, y, 12, ['#F5434F', '#FF8E8E', '#7CC46A'], { shape: ['dot', 'heart'], up: true, size: 11, speed: 420, g: 900 });
    },
    mixing: (x, y) => add({ x: x + rnd(-80, 80), y: y + rnd(-10, 20), vx: rnd(-140, 140), vy: rnd(-260, -120), g: 800, size: rnd(5, 10), life: 0.6, color: pick(['#FCEBC4', '#FFFFFF', '#F6D9A0']) }),
    doughOk(x, y) { ring(x, y, '#FFE45C', 170); burst(x, y, 16, GOLD, { up: true, size: 16 }); },
    stink(x, y) { for (let i = 0; i < 12; i += 1) add({ x: x + rnd(-60, 60), y, vx: rnd(-70, 70), vy: rnd(-220, -70), drag: 1, size: rnd(30, 60), grow: 40, life: rnd(0.9, 1.6), color: pick(['#A9BD6C', '#8FA05A', '#C3D288']), shape: 'smoke', alpha: 0.8, delay: rnd(0, 0.25), spin: rnd(-1, 1) }); },
    ready(x, y) { ring(x, y, '#FFD84D', 220, 0.6); burst(x, y - 120, 14, GOLD, { size: 17, g: 120, speed: 360 }); },
    fresh(x, y) { burst(x, y, 18, GOLD, { size: 19, g: 300, speed: 460 }); for (let i = 0; i < 5; i += 1) add({ x: x + rnd(-40, 40), y, vx: rnd(-20, 20), vy: rnd(-150, -80), size: rnd(18, 30), grow: 30, life: rnd(0.7, 1.1), color: '#FFFFFF', shape: 'smoke', alpha: 0.55, delay: i * 0.06 }); },
    berry(x, y) { ring(x, y, '#FF6E7C', 120); burst(x, y, 20, ['#F5434F', '#FF8E8E', '#FFD1D6', '#FFFFFF'], { shape: ['heart', 'star'], size: 16, speed: 440 }); },
    love(x, y, n = 9) { for (let i = 0; i < n; i += 1) add({ x: x + rnd(-90, 90), y: y + rnd(-20, 60), vx: rnd(-40, 40), vy: rnd(-260, -130), drag: 0.8, size: rnd(13, 24), life: rnd(0.8, 1.3), color: pick(['#FF7B9C', '#FF9DB2', '#F5434F', '#FFC2D0']), shape: 'heart', rot: rnd(-0.4, 0.4), spin: rnd(-1, 1), delay: i * 0.04 }); },
    angry(x, y) { ring(x, y, '#F0323C', 240, 0.4); burst(x, y, 16, ['#F0323C', '#FF8A2E', '#FFD84D'], { size: 20, speed: 620, g: 200 }); },
    trash(x, y) { for (let i = 0; i < 7; i += 1) add({ x, y, vx: rnd(-130, 130), vy: rnd(-150, -20), drag: 2, size: rnd(22, 40), grow: 40, life: rnd(0.4, 0.7), color: '#D9C7B4', shape: 'smoke', alpha: 0.85 }); },
    combo(n) { burst(450, 620, Math.min(70, 26 + n * 2), PARTY, { shape: ['paper', 'star'], size: 18, speed: 980, g: 760, life: 1.4, flip: 9 }); ring(450, 620, '#FFD84D', 520, 0.6); },
    party(n = 90) { for (let i = 0; i < n; i += 1) add({ x: rnd(0, 900), y: rnd(-260, -20), vx: rnd(-70, 70), vy: rnd(260, 620), g: 90, size: rnd(12, 21), life: rnd(1.8, 3), color: pick(PARTY), shape: pick(['paper', 'paper', 'star', 'heart']), rot: rnd(0, TAU), spin: rnd(-5, 5), flip: rnd(4, 10), delay: rnd(0, 0.7) }); },
    vip(x, y) { ring(x, y, '#FFD84D', 320, 0.7); burst(x, y - 60, 34, GOLD, { size: 22, speed: 640, g: 260, life: 1.2, spread: 0.35 }); },
    rude(x, y) { ring(x, y, '#3A3348', 380, 0.5); for (let i = 0; i < 9; i += 1) add({ x: x + rnd(-110, 110), y: y + 90, vx: rnd(-240, 240), vy: rnd(-70, 0), drag: 2, size: rnd(34, 62), grow: 50, life: rnd(0.6, 1), color: '#8C8296', shape: 'smoke', alpha: 0.8 }); },
    // 오븐이 타면 가게 전체에 회색 연기가 뭉게뭉게
    smokeOut(x, y) {
      for (let i = 0; i < 64; i += 1) {
        const tx = rnd(-40, 940); const ty = rnd(180, 1240); const d = rnd(0, 0.55); const life = rnd(1.5, 2.3);
        add({ x: x + rnd(-60, 60), y: y + rnd(-80, 20), vx: (tx - x) * 1.75, vy: (ty - y) * 1.75, drag: 1.75, size: rnd(70, 120), grow: rnd(60, 110), life, fadeIn: 0.18, color: pick(['#C9C6CF', '#B9B5C0', '#D8D6DD', '#AAA6B2']), shape: 'smoke', alpha: rnd(0.72, 0.94), delay: d, rot: rnd(-0.5, 0.5), spin: rnd(-0.4, 0.4) });
      }
    },
    smoulder: (x, y) => add({ x: x + rnd(-110, 110), y, vx: rnd(-130, 20), vy: rnd(-210, -100), size: rnd(36, 60), grow: 55, life: rnd(1, 1.6), fadeIn: 0.1, color: pick(['#C4C1CA', '#AEAAB6']), shape: 'smoke', alpha: 0.75, spin: rnd(-1, 1) }),
  };
})();
