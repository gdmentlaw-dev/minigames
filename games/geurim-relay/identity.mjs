const hubURL = "https://lrwqrbmsehyevepqlcwp.supabase.co";
const hubPublicKey = "sb_publishable_lORBdTR6LW_Bjf1shr4Z0w_KPIjrLOO";
let client;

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
