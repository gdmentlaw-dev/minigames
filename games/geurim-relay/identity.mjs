const hubURL = "https://lrwqrbmsehyevepqlcwp.supabase.co";
const hubPublicKey = "sb_publishable_lORBdTR6LW_Bjf1shr4Z0w_KPIjrLOO";
let client;

export const loungePage = "https://lounge4p.pages.dev/play/c/geurim-relay";
export const inLounge = location.origin === "https://lounge4p-arcade.kms25kms.workers.dev"
  && location.pathname.startsWith("/cgames/");
const loungeOrigin = new URL(loungePage).origin;
const loadError = "Lounge4P 게임 기록을 확인하지 못했어요. 놀이터에서 다시 열어 주세요.";

// MiniHub.load() returns null for both a missing save and a failed read.
// Confirm an empty slot with LoungeStore before creating a permanent game key.
function confirmEmptySave(game) {
  const rq = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(false), 10000);
    function finish(ok, data) {
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
      if (ok) resolve(data);
      else reject(new Error(loadError));
    }
    function receive(event) {
      if (event.source !== window.parent || event.origin !== loungeOrigin) return;
      const d = event.data;
      if (d?.minihub === 1 && d.rq === rq) finish(d.ok === true, d.data);
    }
    window.addEventListener("message", receive);
    window.parent.postMessage({ minihub: 1, rq, op: "load", args: { game } }, loungeOrigin);
  });
}

export async function loungeSession(hub, game, player) {
  const id = String(player.id);
  async function open() {
    let saved = await hub.load() ?? await confirmEmptySave(game);
    if (saved == null) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const key = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
      if (!await hub.save({ version: 1, playerId: id, loungeKey: key, rooms: [] })) throw new Error(loadError);
      saved = await hub.load();
    }
    if (saved?.playerId !== id || !/^[a-f0-9]{64}$/u.test(saved.loungeKey)) throw new Error(loadError);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id + ":" + saved.loungeKey));
    const key = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    return {
      saved,
      token: "l4p:" + key + ":" + encodeURIComponent(player.name),
      save: progress => hub.save({ ...progress, loungeKey: saved.loungeKey }),
    };
  }
  return navigator.locks ? navigator.locks.request(game + ":lounge:" + id, open) : open();
}

export function hasHubAuth() {
  return typeof window.supabase?.createClient === "function";
}

export async function hubSessionToken() {
  // Use the existing SDK session through the Supabase library's public API.
  if (!hasHubAuth()) throw new Error("미니게임 로그인을 불러오지 못했어요.");
  client ??= window.supabase.createClient(hubURL, hubPublicKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("공용 사이트에 다시 로그인해 주세요.");
  return data.session.access_token;
}
