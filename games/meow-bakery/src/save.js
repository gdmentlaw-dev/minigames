// 저장: 로그인한 경우 MiniHub.save(서버), 아니면 이 기기(localStorage)에 저장해요.
// localStorage 키는 팀 규칙대로 <게임ID>_ 로 시작해요.
const KEY = 'meow-bakery_state';
const GAME_ID = 'meow-bakery';

let remote = null; // 서버에서 불러온 저장값
let cloudOn = false; // 로그인되어 서버 저장을 쓸 수 있을 때 true
let timer = null;

export function defaultState() {
  return { wallet: 0, lifetime: 0, inventory: {}, goods: {}, history: [] };
}

const clean = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const cleanMap = (m) => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).map(([k, v]) => [k, clean(v)]));

function normalize(raw) {
  if (!raw || typeof raw !== 'object') return defaultState();
  return {
    wallet: clean(raw.wallet),
    lifetime: clean(raw.lifetime),
    inventory: cleanMap(raw.inventory),
    goods: cleanMap(raw.goods),
    history: Array.isArray(raw.history) ? raw.history.slice(0, 10) : [],
  };
}

// 게임이 열릴 때 1번: 로그인(MiniHub.init)과 서버 저장값 불러오기
export async function initCloud() {
  const hub = window.MiniHub;
  if (!hub) return;
  try {
    const player = await hub.init(GAME_ID);
    if (!player || !player.id || player.id === 'offline') return;
    cloudOn = true;
    remote = await hub.load();
  } catch (e) {
    console.error('Meow Bakery 저장 데이터를 불러오지 못했어요.', e);
  }
}

export function loadState() {
  if (cloudOn) return normalize(remote);
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch (e) {
    return defaultState();
  }
}

async function pushCloud(state) {
  try { await window.MiniHub.save(state); } catch (e) { console.error('서버 저장 실패', e); }
}

export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) { /* 저장 공간을 못 쓰는 환경 */ }
  if (!cloudOn) return;
  clearTimeout(timer);
  timer = setTimeout(() => pushCloud(state), 1500); // 너무 자주 저장하지 않게 모아서 보내요
}

export function flushState(state) {
  if (!cloudOn) return;
  clearTimeout(timer);
  return pushCloud(state);
}

// 누적 매출(츄르)을 랭킹에 올려요. 영업을 종료할 때마다 1번.
export async function submitLifetime(lifetime) {
  if (!cloudOn || !(lifetime > 0)) return null;
  try { return await window.MiniHub.submitScore(lifetime); } catch (e) { console.error('점수 제출 실패', e); return null; }
}
