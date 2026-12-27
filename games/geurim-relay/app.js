import { hasHubAuth, hubSessionToken, inLounge, loungePage, loungeSession } from "./identity.mjs?v=lounge1";
import { cleanProgress, rememberRoom } from "./progress.mjs";

const GAME_ID = "geurim-relay";
const GAME_URL = "https://minigame63.pages.dev/games/geurim-relay/";
const API_BASE = "https://geurim-relay.earthy-chick-9380.chatgpt.site/api";
const byId = (id) => document.getElementById(id);
const roomCodePattern = /^[A-HJ-NP-Z2-9]{7}$/u;
const colors = {
  red: "#e0463b", orange: "#f28c28", yellow: "#f2cb16", green: "#2b9b61",
  blue: "#286ee9", indigo: "#353a91", purple: "#8d48bc", black: "#20231e",
};
const canvas = byId("drawing");
const context = canvas.getContext("2d");
const roomParam = (new URLSearchParams(location.search).get("room") ?? "").trim().toUpperCase();
const code = roomCodePattern.test(roomParam) ? roomParam : "";
const roomRecord = (value) => progress.rooms.find((room) => room.code === value);
const tools = Array.from(document.querySelectorAll("[data-tool]"));
const sizeButtons = Array.from(document.querySelectorAll("[data-size]"));
const brushSizes = {
  pen: { fine: 4, medium: 8, bold: 20 },
  eraser: { fine: 10, medium: 24, bold: 36 },
};
const savedDrawings = new Map();

let state;
let viewing = 0;
let mode = "join";
let loadingRooms = false;
let nextRooms = null;
let listedRooms = [];
let lobbyTimer;
let hallRequest = 0;
let token = "";
let player;
let lounge;
let progress;
let ready = false;
let profile;
let lastSubmittedScore = -1;
let submittingScore = false;
let canDelete = false;
let brush = "black";
let penColor = "black";
const brushWidths = { pen: brushSizes.pen.medium, eraser: brushSizes.eraser.medium };
let strokes = [];
let redoStrokes = [];
let points = 0;
let active;
let boardKey = "";
let draftKey = "";
let roomRefresh;
let editing = false;
let sending = false;
let voting = false;
let drawingRequest = 0;
let countMessage = "";

function getStored(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function putStored(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return false;
  }
  return true;
}

function storedJSON(key, fallback) {
  try { return JSON.parse(getStored(key)) ?? fallback; } catch { return fallback; }
}

function progressKey() { return GAME_ID + "_" + player.id + "_progress"; }

async function saveProgress() {
  progress.updatedAt = Date.now();
  if (inLounge) {
    if (!await lounge.save(progress)) throw new Error("Lounge4P에 저장하지 못했어요. 다시 시도해 주세요.");
    return true;
  }
  putStored(progressKey(), JSON.stringify(progress));
  const saved = await MiniHub.save(progress);
  if (!saved) status("room-status", "이 기기에는 저장했어요. 다른 기기에서 이어하려면 연결 후 다시 저장해 주세요.", true);
  return saved;
}

function updateChallenge() {
  const points = state?.myScore?.points ?? profile?.myScore?.points ?? 0;
  byId("challenge-score").textContent = points + "점";
  byId("my-total").textContent = "내 누적 " + points + "점 · 정답마다 5점";
  byId("delete-room").hidden = !canDelete;
}

async function recordGlobalScore() {
  const score = state?.myScore?.points ?? profile?.myScore?.points ?? 0;
  if (!ready || submittingScore || score <= 0 || score <= lastSubmittedScore) return;
  submittingScore = true;
  try {
    const result = await MiniHub.submitScore(score, { toast: false });
    if (result) lastSubmittedScore = score;
  } catch {
    // The game server still has the score. Try syncing with the hub on the next refresh.
  } finally {
    submittingScore = false;
  }
}

function renderRanking(result) {
  canDelete = result.canDelete ?? profile?.player?.isAdmin ?? false;
  if (result.myScore) {
    profile.myScore = result.myScore;
    updateChallenge();
  }
  const rankings = result.leaderboard ?? [];
  byId("no-rankings").hidden = rankings.length > 0;
  byId("leaderboard").replaceChildren(...rankings.map((entry) => {
    const row = node("li", undefined, "ranking-row");
    if (entry.rank <= 3) row.classList.add("place-" + entry.rank);
    const name = entry.name + (entry.id === profile.player.id ? " (나)" : "");
    row.append(node("span", entry.rank + "위", "rank-badge"), node("strong", name), node("span", entry.points + "점", "rank-points"));
    return row;
  }));
}

function status(id, message = "", error = false) {
  const element = byId(id);
  element.textContent = message;
  element.classList.toggle("error", error);
  element.hidden = !message;
}

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function weekLabel(week) {
  const start = new Date(week + "T00:00:00Z");
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const month = start.getUTCMonth() + 1;
  const date = start.getUTCDate();
  const number = Math.ceil(date / 7);
  return `${start.getUTCFullYear()}년 ${month}월 ${number}주차 (${month}/${date}~${end.getUTCMonth() + 1}/${end.getUTCDate()})`;
}

function hallEntry(entry, index) {
  const item = node("li", undefined, "hall-entry");
  const drawing = node("canvas", undefined, "hall-drawing");
  drawing.width = canvas.width;
  drawing.height = canvas.height;
  drawing.setAttribute("role", "img");
  drawing.setAttribute("aria-label", entry.answer + " 그림");
  drawAll(entry.strokes ?? [], drawing);
  const body = node("div", undefined, "hall-entry-body");
  const heading = node("div", undefined, "hall-entry-title");
  heading.append(node("span", `${index + 1}위`, "hall-place"), node("strong", entry.answer));
  const names = node("dl", undefined, "hall-names");
  names.append(node("dt", "출제자"), node("dd", entry.drawer), node("dt", "정답자"), node("dd", entry.winner));
  body.append(heading, names, node("p", `추천 ${entry.votes}`, "hall-votes"));
  item.append(drawing, body);
  return item;
}

async function loadHall(week = "") {
  const request = ++hallRequest;
  const select = byId("hall-week");
  const list = byId("hall-entries");
  list.setAttribute("aria-busy", "true");
  list.replaceChildren();
  byId("hall-retry").hidden = true;
  status("hall-status", "그림을 불러오는 중이에요.");
  try {
    const query = week ? "?week=" + encodeURIComponent(week) : "";
    const result = await api("/hall" + query, undefined, false);
    if (request !== hallRequest) return;
    const options = result.weeks.map((value) => {
      const option = node("option", weekLabel(value) + (value === result.currentWeek ? " · 이번 주" : ""));
      option.value = value;
      return option;
    });
    select.replaceChildren(...options);
    select.value = result.week;
    select.disabled = false;
    list.replaceChildren(...result.entries.map(hallEntry));
    const current = result.week === result.currentWeek;
    status("hall-status", current
      ? (result.entries.length ? "현재 순위예요. 한 주가 끝나면 최종 순위를 확정해요." : "이번 주에 아직 추천받은 그림이 없어요.")
      : (result.entries.length ? "확정된 주간 순위예요." : "이 주에 선정된 그림이 없어요."));
  } catch (error) {
    if (request !== hallRequest) return;
    status("hall-status", error.message, true);
    byId("hall-retry").hidden = false;
  } finally {
    if (request === hallRequest) list.setAttribute("aria-busy", "false");
  }
}

function roomURL(value) {
  const url = new URL("./", location.href);
  url.searchParams.set("room", value);
  return url;
}

async function api(path, body, useToken = true) {
  const headers = { "X-MiniHub-Token": inLounge ? lounge.token : await hubSessionToken() };
  if (useToken && token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(API_BASE + path, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    credentials: "omit",
    signal: AbortSignal.timeout(20000),
  }).catch(() => { throw new Error("게임 서버에 연결하지 못했어요. 연결을 확인하고 다시 시도해 주세요."); });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error ?? "연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function selectMode(value) {
  mode = value;
  const joining = mode === "join";
  byId("create-mode").setAttribute("aria-pressed", !joining);
  byId("join-mode").setAttribute("aria-pressed", joining);
  byId("room-browser").hidden = !joining || !ready;
  byId("invited-room").hidden = !joining || !code;
  byId("enter").hidden = joining && !code;
  byId("room-title-field").hidden = joining || !!profile?.owned?.title;
  byId("new-room-title").required = !joining && !profile?.owned?.title;
  byId("owned-room").hidden = joining || !profile?.owned;
  byId("owned-room").textContent = profile?.owned ? "이미 만든 방이 있어요. 이어서 참여해 주세요." : "";
  byId("enter").firstElementChild.textContent = joining ? "방 입장하기" : profile?.owned ? "내 방 이어하기" : "게임 시작";
  status("entry-status");
  if (joining && ready) void loadRooms();
}

function roomOption(room) {
  const item = node("li");
  const button = node("button", undefined, "room-option");
  button.type = "submit";
  button.name = "room";
  button.value = room.code;
  button.disabled = sending;
  const title = room.title || room.host + " 님의 방";
  const text = node("span", undefined, "room-option-text");
  const label = inLounge ? title + " · " + room.code : title;
  text.append(node("strong", label), node("span", room.host + " · " + room.players + "명 참여 · " + room.round + "번째 문제", "room-option-meta"));
  button.append(text, node("span", room.published_at ? "맞히러 가기" : "출제 중", "room-option-state"));
  button.setAttribute("aria-label", title + " 입장, " + room.players + "명 참여, " + (room.published_at ? "풀이 중" : "출제 중"));
  item.append(button);
  if (canDelete) {
    const remove = node("button", "삭제", "tool danger room-delete");
    remove.type = "button";
    remove.setAttribute("aria-label", title + " 삭제");
    remove.addEventListener("click", () => void deleteRoom(room.code, title));
    item.append(remove);
  }
  return item;
}

function renderRecent() {
  const recentCodes = progress.rooms.map((room) => room.code);
  byId("recent").hidden = !recentCodes.length;
  const links = recentCodes.map((value, index) => {
    const room = listedRooms.find((entry) => entry.code === value);
    const link = node("a", room ? room.title || room.host + " 님의 방" : "참여한 방 " + (index + 1));
    link.href = roomURL(value).href;
    return link;
  });
  byId("recent").replaceChildren(node("strong", "최근 참여한 방"), ...links);
}

async function loadRooms(more = false, quiet = false) {
  if (!ready || loadingRooms || sending || byId("lobby").hidden || mode !== "join") return;
  loadingRooms = true;
  byId("refresh-rooms").disabled = true;
  byId("more-rooms").disabled = true;
  byId("room-list").setAttribute("aria-busy", "true");
  if (!quiet) status("rooms-status", "방을 불러오는 중…");
  try {
    const cursor = more && nextRooms ? "?before=" + encodeURIComponent(nextRooms) : "";
    const result = await api("/rooms" + cursor, undefined, false);
    renderRanking(result);
    void recordGlobalScore();
    const previous = more ? listedRooms : [];
    listedRooms = [...new Map([...previous, ...result.rooms].map((room) => [room.code, room])).values()];
    nextRooms = result.next;
    byId("room-list").replaceChildren(...listedRooms.map(roomOption));
    byId("more-rooms").hidden = !nextRooms;
    status("rooms-status", listedRooms.length ? "" : "아직 열린 방이 없어요. 새 방을 만들어 첫 그림을 남겨 보세요.");
    renderRecent();
  } catch (error) {
    status("rooms-status", error.message, true);
  } finally {
    loadingRooms = false;
    byId("refresh-rooms").disabled = false;
    byId("more-rooms").disabled = false;
    byId("room-list").setAttribute("aria-busy", "false");
  }
}

function showLobby() {
  state = undefined;
  byId("lobby").hidden = false;
  byId("room").hidden = true;
  byId("player-name").textContent = player.name + " 님으로 참여해요";
  selectMode("join");
  if (roomParam) {
    if (code) byId("join-title").textContent = "초대받은 방에 입장";
    else status("entry-status", "초대 링크를 확인하거나 목록에서 방을 골라 주세요.", true);
  }
  renderRecent();
  const weeks = byId("hall-week");
  void loadHall(weeks.disabled ? "" : weeks.value);
  clearInterval(lobbyTimer);
  lobbyTimer = setInterval(() => {
    if (!document.hidden && listedRooms.length <= 20) void loadRooms(false, true);
  }, 30000);
}

byId("create-mode").addEventListener("click", () => selectMode("create"));
byId("join-mode").addEventListener("click", () => selectMode("join"));
byId("refresh-rooms").addEventListener("click", () => void loadRooms());
byId("more-rooms").addEventListener("click", () => void loadRooms(true));
byId("hall-week").addEventListener("change", (event) => void loadHall(event.target.value));
byId("hall-retry").addEventListener("click", () => void loadHall(byId("hall-week").disabled ? "" : byId("hall-week").value));
byId("entry-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (sending || !ready) return;
  const joining = mode === "join";
  const entered = event.submitter?.name === "room" ? event.submitter.value : code;
  if (joining && !roomCodePattern.test(entered)) {
    status("entry-status", "입장할 방을 목록에서 골라 주세요.", true);
    return;
  }
  if (joining && roomRecord(entered)?.token) {
    location.assign(roomURL(entered));
    return;
  }

  sending = true;
  for (const id of ["enter", "create-mode", "join-mode"]) byId(id).disabled = true;
  for (const button of byId("room-list").querySelectorAll("button")) button.disabled = true;
  status("entry-status", "방에 들어가는 중…");
  try {
    const joined = await api(joining ? "/rooms/" + entered + "/join" : "/rooms", {
      title: byId("new-room-title").value,
      legacyRooms: progress.rooms,
    }, false);
    rememberRoom(progress, joined.code, joined.token);
    const saved = await saveProgress();
    if (saved || getStored(progressKey())) location.assign(roomURL(joined.code));
    else status("entry-status", "브라우저에서 사이트 저장 공간을 허용한 뒤 다시 입장해 주세요.", true);
  } catch (error) {
    status("entry-status", error.message, true);
  } finally {
    sending = false;
    for (const id of ["enter", "create-mode", "join-mode"]) byId(id).disabled = false;
    for (const button of byId("room-list").querySelectorAll("button")) button.disabled = false;
  }
});

function drawSegment(ctx, stroke, start, end) {
  const { points, tool, width } = stroke;
  ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
  ctx.strokeStyle = colors[tool] ?? "#000";
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (start === end) {
    ctx.arc(points[start], points[start + 1], width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(points[start], points[start + 1]);
    for (let index = start + 2; index <= end; index += 2) ctx.lineTo(points[index], points[index + 1]);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
}

function drawAll(list, target = canvas) {
  const ctx = target === canvas ? context : target.getContext("2d");
  ctx.clearRect(0, 0, target.width, target.height);
  for (const stroke of list) drawSegment(ctx, stroke, 0, stroke.points.length - 2);
}

function saveDraft() {
  if (!draftKey) return;
  if (!putStored(draftKey, strokes.length ? JSON.stringify(strokes) : null)) {
    status("board-status", "브라우저에 임시 저장할 수 없어요. 그림을 올릴 때까지 이 화면을 열어 두세요.", true);
  }
}

function syncTools() {
  byId("undo").disabled = sending || !!active || !strokes.length;
  byId("redo").disabled = sending || !!active || !redoStrokes.length;
  byId("clear").disabled = sending || !!active || !strokes.length;
  byId("reroll").disabled = sending || !!active;
  byId("publish").disabled = sending || !strokes.some((stroke) => stroke.tool !== "eraser");
  if (editing) byId("blank").hidden = strokes.length > 0;
}

function brushType() { return brush === "eraser" ? "eraser" : "pen"; }

function showBrush() {
  const type = brushType();
  const width = brushWidths[type];
  byId("pen").setAttribute("aria-pressed", type === "pen");
  byId("eraser").setAttribute("aria-pressed", type === "eraser");
  byId("width").value = width;
  byId("width-value").value = width;
  for (const button of tools) button.setAttribute("aria-pressed", button.dataset.tool === brush);
  for (const button of sizeButtons) button.setAttribute("aria-pressed", brushSizes[type][button.dataset.size] === width);
}

function position(event) {
  const bounds = canvas.getBoundingClientRect();
  return [
    Math.round(Math.max(0, Math.min(canvas.width, (event.clientX - bounds.left) * canvas.width / bounds.width))),
    Math.round(Math.max(0, Math.min(canvas.height, (event.clientY - bounds.top) * canvas.height / bounds.height))),
  ];
}

canvas.addEventListener("pointerdown", (event) => {
  if (!editing || sending || active || event.button !== 0) return;
  if (strokes.length >= 500 || points >= 20_000) {
    status("board-status", "그림이 가득 찼어요. 마지막 획을 되돌리거나 그림을 올려 주세요.", true);
    return;
  }
  if (brush === "eraser" && !strokes.length) return;
  event.preventDefault();
  const stroke = { tool: brush, width: Number(byId("width").value), points: position(event) };
  active = { id: event.pointerId, stroke };
  canvas.setPointerCapture(event.pointerId);
  redoStrokes = [];
  strokes.push(stroke);
  points++;
  drawSegment(context, stroke, 0, 0);
  syncTools();
});

canvas.addEventListener("pointermove", (event) => {
  if (active?.id !== event.pointerId) return;
  const stroke = active.stroke;
  const samples = event.getCoalescedEvents?.() ?? [];
  const start = stroke.points.length - 2;
  for (const sample of samples.length ? samples : [event]) {
    if (points >= 20_000) break;
    const [x, y] = position(sample);
    const last = stroke.points.length - 2;
    if (Math.hypot(x - stroke.points[last], y - stroke.points[last + 1]) < 2) continue;
    stroke.points.push(x, y);
    points++;
  }
  const end = stroke.points.length - 2;
  if (end > start) drawSegment(context, stroke, start, end);
});

function endStroke(event) {
  if (active?.id !== event.pointerId) return;
  active = null;
  saveDraft();
  syncTools();
}

for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(event, endStroke);
window.addEventListener("pagehide", () => { if (active) saveDraft(); });

for (const button of tools) {
  button.addEventListener("click", () => {
    brush = penColor = button.dataset.tool;
    showBrush();
  });
}
byId("pen").addEventListener("click", () => { brush = penColor; showBrush(); });
byId("eraser").addEventListener("click", () => { brush = "eraser"; showBrush(); });
for (const button of sizeButtons) button.addEventListener("click", () => {
  const type = brushType();
  brushWidths[type] = brushSizes[type][button.dataset.size];
  showBrush();
});
byId("width").addEventListener("input", (event) => {
  brushWidths[brushType()] = Number(event.target.value);
  showBrush();
});

function undoStroke() {
  if (active || sending || !strokes.length) return;
  const stroke = strokes.pop();
  redoStrokes.push(stroke);
  points -= stroke.points.length / 2;
  drawAll(strokes);
  saveDraft();
  syncTools();
}

function redoStroke() {
  if (active || sending || !redoStrokes.length) return;
  const stroke = redoStrokes.pop();
  strokes.push(stroke);
  points += stroke.points.length / 2;
  drawAll(strokes);
  saveDraft();
  syncTools();
}

byId("undo").addEventListener("click", undoStroke);
byId("redo").addEventListener("click", redoStroke);
document.addEventListener("keydown", (event) => {
  if (!editing || !(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "z"
    || event.target.closest("input, textarea, select, [contenteditable]")) return;
  event.preventDefault();
  if (event.shiftKey) redoStroke();
  else undoStroke();
});
byId("clear").addEventListener("click", () => {
  if (active || !confirm("그림을 모두 지울까요?")) return;
  strokes = [];
  redoStrokes = [];
  points = 0;
  drawAll(strokes);
  saveDraft();
  syncTools();
});
showBrush();

function renderSidebar() {
  const playerList = state.players.map((player) => {
    const row = node("li", undefined, "player");
    const avatar = node("span", Array.from(player.name)[0], "avatar");
    avatar.setAttribute("aria-hidden", "true");
    row.append(avatar, node("span", player.name + (player.id === state.member.id ? " (나)" : ""), "player-name"),
      node("span", player.wins + "회 정답", "player-score"));
    return row;
  });
  byId("player-count").textContent = state.players.length + "명";
  byId("players").replaceChildren(...playerList);
  byId("no-history").hidden = state.history.length > 0;
  const historyList = state.history.map((round) => {
    const row = node("li");
    const button = node("button", undefined, "history-row");
    button.type = "button";
    button.setAttribute("aria-current", viewing === round.number);
    button.append(node("span", round.number + "회 · " + round.revealed), node("span", round.winner));
    button.addEventListener("click", () => {
      viewing = round.number;
      renderRoom(true);
      byId("round-title").focus();
    });
    row.append(button);
    return row;
  });
  byId("history").replaceChildren(...historyList);
}

async function renderPublished(round) {
  const request = ++drawingRequest;
  try {
    if (!savedDrawings.has(round.number)) {
      const drawing = await api("/rooms/" + code + "/rounds/" + round.number + "/drawing");
      if (savedDrawings.size >= 20) savedDrawings.delete(savedDrawings.keys().next().value);
      savedDrawings.set(round.number, drawing.strokes);
    }
    if (request !== drawingRequest) return;
    drawAll(savedDrawings.get(round.number));
    byId("blank").hidden = true;
  } catch (error) {
    if (request !== drawingRequest) return;
    boardKey = "";
    byId("blank-text").textContent = "그림을 불러오지 못했어요. 잠시 뒤 다시 불러옵니다.";
  }
}

function renderVote(round) {
  const visible = !!round.winner_id && Number.isInteger(round.votes);
  byId("vote-panel").hidden = !visible;
  if (!visible) return;
  const vote = byId("vote");
  vote.disabled = voting || !round.can_vote;
  vote.setAttribute("aria-pressed", !!round.liked);
  vote.textContent = round.liked ? "추천했어요" : "잘 그렸어요";
  const count = `추천 ${round.votes}`;
  if (byId("vote-count").textContent !== count) byId("vote-count").textContent = count;
}

function renderRoom(force = false) {
  byId("room-content").hidden = false;
  if (viewing && !state.history.some((round) => round.number === viewing)) viewing = 0;
  const round = viewing ? state.history.find((round) => round.number === viewing) : state.current;
  const guesses = round.guesses ?? [];
  byId("no-guesses").hidden = guesses.length > 0;
  byId("guesses").replaceChildren(...guesses.map((guess) => {
    const row = node("li", undefined, "guess-row");
    row.append(node("span", guess.name, "guess-name"), node("strong", guess.answer));
    return row;
  }));
  byId("room-title").firstChild.textContent = (state.title || "우리 방") + " ";
  canDelete = state.canDelete;
  const sidebarKey = JSON.stringify([state.players, state.history, viewing]);
  if (force || sidebarKey !== countMessage) {
    countMessage = sidebarKey;
    renderSidebar();
  }
  renderVote(round);
  const isDrawer = round.drawer_id === state.member.id;
  const isPublished = !!round.published_at;
  const revision = isDrawer && !isPublished ? round.rerolls_used ?? 0 : 0;
  const key = [round.number, round.published_at, round.winner_id, revision].join("/");
  if (key === boardKey) return;
  boardKey = key;
  drawingRequest++;

  if (active) saveDraft();
  active = null;
  editing = !viewing && isDrawer && !isPublished;
  draftKey = editing ? GAME_ID + "_" + player.id + "_draft_" + code + "_" + state.member.id + "_" + round.number
    + (revision ? "_" + revision : "") : "";
  strokes = editing ? storedJSON(draftKey, []) : [];
  redoStrokes = [];
  points = strokes.reduce((total, stroke) => total + stroke.points.length / 2, 0);

  byId("round-number").textContent = round.number + "번째 문제";
  byId("round-state").textContent = viewing ? "정답 공개" : isPublished ? "풀이 중" : "출제 중";
  byId("return-round").hidden = !viewing;
  byId("tools").hidden = !editing;
  byId("draw-actions").hidden = !editing;
  byId("guess-form").hidden = !!viewing || isDrawer || !isPublished;
  byId("paper").classList.toggle("editable", editing);
  byId("guess").value = "";
  byId("secret").hidden = !editing;
  byId("word").textContent = editing ? round.revealed : "";
  if (editing) {
    byId("dictionary").href = round.dictionary
      ? "https://ko.dict.naver.com/#/entry/koko/" + round.dictionary
      : "https://ko.dict.naver.com/#/search?query=" + encodeURIComponent(round.revealed);
  }
  status("board-status");

  let heading = "그림을 기다리는 중";
  let description = round.drawer + " 님이 그림을 올리면 이 방에서 풀 수 있어요.";
  let blank = "아직 그림이 올라오지 않았어요.";
  if (viewing) {
    heading = "정답은 " + round.revealed;
    description = round.drawer + " 님이 그렸고, " + round.winner + " 님이 가장 먼저 맞혔어요.";
  } else if (editing) {
    heading = "내가 그림을 그릴 차례";
    description = "아래 단어를 그림으로 표현해 주세요.";
    blank = "여기에 그림을 그려 보세요.";
  } else if (isPublished && isDrawer) {
    heading = "그림을 올렸어요";
    description = "가장 먼저 맞힌 친구가 다음 그림을 그려요.";
  } else if (isPublished) {
    heading = "이 그림은 뭘까요?";
    description = round.drawer + " 님의 그림 · 정답 " + round.letters + "글자";
  }

  byId("round-title").textContent = heading;
  byId("round-desc").textContent = description;
  byId("blank-text").textContent = isPublished ? "그림을 불러오는 중…" : blank;
  byId("blank").hidden = false;
  drawAll(strokes);
  if (editing) syncTools();
  if (isPublished) void renderPublished(round);
}

function refresh() {
  if (!token) return Promise.resolve(false);
  if (!roomRefresh) roomRefresh = loadRoomState().finally(() => { roomRefresh = null; });
  return roomRefresh;
}

async function refreshAfterWrite() {
  if (roomRefresh) await roomRefresh;
  return refresh();
}

async function loadRoomState() {
  try {
    const next = await api("/rooms/" + code);
    const advanced = state && next.current.number > state.current.number;
    state = next;
    renderRoom();
    updateChallenge();
    void recordGlobalScore();
    if (advanced) {
      const latest = next.history[0];
      status("room-status", latest.winner_id === next.member.id
        ? "정답! 다음 문제는 내가 내요."
        : latest.winner + " 님이 ‘" + latest.revealed + "’ 정답을 맞혔어요.");
    } else if (byId("room-status").classList.contains("error") || !byId("room-status").dataset.ready) {
      status("room-status");
    }
    byId("room-status").dataset.ready = "true";
    return true;
  } catch (error) {
    if (error.status === 401 || error.status === 404) {
      if (error.status === 404 && profile?.owned?.code === code) profile.owned = null;
      progress.rooms = progress.rooms.filter((room) => room.code !== code);
      await saveProgress();
      token = "";
      showLobby();
      status("entry-status", error.status === 404 ? "운영자가 삭제했거나 존재하지 않는 방이에요." : "이 방에 다시 입장해 주세요.", true);
    } else {
      status("room-status", "방을 불러오지 못했어요. 잠시 뒤 다시 연결합니다.", true);
    }
    return false;
  }
}

byId("return-round").addEventListener("click", () => {
  viewing = 0;
  renderRoom(true);
  byId("round-title").focus();
});

byId("vote").addEventListener("click", async () => {
  const round = state?.history.find((item) => item.number === viewing);
  if (!round?.can_vote || voting) return;
  voting = true;
  renderVote(round);
  try {
    const vote = await api(`/rooms/${code}/rounds/${round.number}/vote`, { liked: !round.liked });
    if (roomRefresh) await roomRefresh;
    const latest = state?.history.find((item) => item.number === round.number);
    if (latest) Object.assign(latest, vote);
    status("board-status", vote.liked ? "이 그림을 추천했어요." : "추천을 취소했어요.");
  } catch (error) {
    if (error.status === 409) await refreshAfterWrite();
    status("board-status", error.message, true);
  } finally {
    voting = false;
    const selected = viewing ? state?.history.find((item) => item.number === viewing) : state?.current;
    if (selected) renderVote(selected);
  }
});

byId("reroll").addEventListener("click", async () => {
  if (!editing || sending || active) return;
  if (strokes.length && !confirm("다른 단어를 뽑으면 지금 그린 그림이 지워져요. 바꿀까요?")) return;
  const round = state.current;
  const expectedRerolls = round.rerolls_used ?? 0;
  const previousDraft = draftKey;
  sending = true;
  syncTools();
  status("board-status", "다른 단어를 뽑는 중이에요.");
  try {
    const next = await api(`/rooms/${code}/rounds/${round.number}/reroll`, { expectedRerolls });
    if (roomRefresh) await roomRefresh;
    if (next.current.number === round.number && next.current.rerolls_used > expectedRerolls) {
      putStored(previousDraft, null);
      if (state?.current.number === round.number && (state.current.rerolls_used ?? 0) < next.current.rerolls_used && !state.current.published_at) {
        state = next;
        renderRoom();
      }
      if (editing) status("board-status", "다른 단어를 뽑았어요.");
    } else {
      await refreshAfterWrite();
    }
  } catch (error) {
    if (error.status === 409) await refreshAfterWrite();
    status("board-status", error.message, true);
  } finally {
    sending = false;
    syncTools();
  }
});

byId("copy").addEventListener("click", async () => {
  const link = inLounge ? "그림 릴레이 · 대기방 목록에서 " + code + " 선택 " + loungePage : roomURL(code).href;
  try {
    await navigator.clipboard.writeText(link);
    byId("invite").hidden = true;
    status("room-status", "초대 링크를 복사했어요.");
  } catch {
    byId("invite").hidden = false;
    byId("invite-url").value = link;
    byId("invite-url").select();
    status("room-status", "아래 초대 링크를 복사해 주세요.");
  }
});

byId("publish").addEventListener("click", async () => {
  if (!editing || sending || active) return;
  const key = draftKey;
  const round = state.current;
  if (!context.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 3 && value > 0)) {
    status("board-status", "그림을 그린 뒤 올려 주세요.", true);
    return;
  }
  sending = true;
  syncTools();
  status("board-status", "그림을 올리는 중…");
  try {
    await api(`/rooms/${code}/rounds/${round.number}/drawing`, { strokes, expectedRerolls: round.rerolls_used ?? 0 });
    putStored(key, null);
    await refreshAfterWrite();
    status("room-status", "그림을 올렸어요. 친구에게 초대 링크를 보내 보세요.");
  } catch (error) {
    if (error.status === 409) await refreshAfterWrite();
    status("board-status", error.message, true);
  } finally {
    sending = false;
    syncTools();
    updateChallenge();
  }
});

byId("guess-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (sending || viewing) return;
  sending = true;
  const number = state.current.number;
  byId("submit-guess").disabled = true;
  status("board-status", "정답 확인 중…");
  try {
    const response = await api(`/rooms/${code}/rounds/${number}/guess`, { answer: byId("guess").value });
    if (response.correct) {
      status("room-status", "정답! 다음 문제는 내가 내요.");
      await refreshAfterWrite();
      if (state?.history.some((round) => round.number === number)) {
        viewing = number;
        renderRoom(true);
        byId("round-title").focus();
      }
      await saveProgress();
      await recordGlobalScore();
    } else {
      await refresh();
      status("board-status", "아쉬워요! 그림을 다시 보고 맞혀 보세요.", true);
      byId("guess").select();
    }
  } catch (error) {
    status("board-status", error.message, true);
    if (error.status === 409) await refreshAfterWrite();
  } finally {
    sending = false;
    byId("submit-guess").disabled = false;
    if (editing) syncTools();
    updateChallenge();
  }
});

function drawExample() {
  const ctx = byId("example").getContext("2d");
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = colors.black;
  ctx.fillStyle = "#fffefa";
  ctx.beginPath();
  ctx.moveTo(183, 102);
  ctx.bezierCurveTo(181, 73, 202, 47, 251, 29);
  ctx.bezierCurveTo(279, 56, 287, 79, 277, 103);
  ctx.quadraticCurveTo(235, 87, 183, 102);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e0463b";
  ctx.beginPath();
  ctx.moveTo(183, 102);
  ctx.quadraticCurveTo(237, 80, 277, 103);
  ctx.bezierCurveTo(266, 129, 206, 136, 183, 102);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = colors.green;
  ctx.beginPath();
  ctx.moveTo(248, 30);
  ctx.quadraticCurveTo(233, 12, 216, 18);
  ctx.quadraticCurveTo(226, 30, 248, 30);
  ctx.quadraticCurveTo(252, 15, 263, 11);
  ctx.stroke();
  ctx.strokeStyle = colors.blue;
  ctx.beginPath();
  ctx.moveTo(144, 48); ctx.lineTo(156, 58);
  ctx.moveTo(136, 71); ctx.lineTo(151, 70);
  ctx.moveTo(309, 101); ctx.lineTo(320, 94);
  ctx.moveTo(313, 113); ctx.lineTo(328, 115);
  ctx.stroke();
  ctx.fillStyle = colors.black;
  for (const [x, y] of [[216, 106], [237, 114], [253, 102]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, 2.5, 4, -.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

drawExample();

byId("hub-exit").addEventListener("click", () => MiniHub.exit());
byId("change-name").addEventListener("click", async () => {
  await MiniHub.changeName();
  location.reload();
});

async function deleteRoom(roomCode, title) {
  if (sending || !canDelete || !confirm("‘" + title + "’ 방을 삭제할까요? 참가자의 누적 점수는 유지됩니다.")) return;
  sending = true;
  try {
    await api("/rooms/" + roomCode + "/delete", {}, false);
    if (!byId("room").hidden) location.assign(new URL("./", location.href));
  } catch (error) {
    status("entry-status", error.message, true);
  } finally {
    sending = false;
    if (!byId("lobby").hidden) {
      profile = await api("/me", undefined, false);
      selectMode(mode);
      await loadRooms();
    }
  }
}
byId("delete-room").addEventListener("click", () => void deleteRoom(code, state?.title || "현재 방"));

async function boot() {
  const gameURL = new URL(GAME_URL);
  if (code) gameURL.searchParams.set("room", code);
  byId("change-name").hidden = inLounge;
  if (inLounge && window.parent === window) {
    location.replace(loungePage);
    return;
  }
  try {
    player = await MiniHub.init(GAME_ID, { askName: !inLounge });
    if (!player?.id || player.id === "offline") throw new Error("공용 사이트에 로그인한 뒤 다시 열어 주세요.");
    byId("player-name").textContent = player.name + " 님으로 참여해요";
    if (inLounge) {
      lounge = await loungeSession(MiniHub, GAME_ID, player);
      progress = cleanProgress(lounge.saved, String(player.id));
    } else {
      const local = cleanProgress(storedJSON(progressKey(), null), player.id);
      const remote = cleanProgress(await MiniHub.load(), player.id);
      progress = local.updatedAt > remote.updatedAt ? local : remote;
    }
    profile = await api("/me", undefined, false);
    if (!inLounge && profile.realNameValid) {
      await api("/account/link", { rooms: progress.rooms }, false);
      profile = await api("/me", undefined, false);
    }
    canDelete = !!profile.player.isAdmin;
    ready = profile.realNameValid;
    byId("real-name-warning").hidden = ready;
    renderRanking(profile);
    updateChallenge();
    if (!ready) {
      showLobby();
      for (const id of ["enter", "create-mode"]) byId(id).disabled = true;
      return;
    }
    await recordGlobalScore();
    for (const id of ["enter", "create-mode", "join-mode"]) byId(id).disabled = false;
    token = code && roomRecord(code)?.token;
    if (code && token) {
      byId("lobby").hidden = true;
      byId("room").hidden = false;
      byId("room-code").textContent = code;
      status("room-status", "방을 불러오는 중…");
      await refresh();
      setInterval(() => { if (!document.hidden) void refresh(); }, 8000);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) void refresh(); });
    } else {
      showLobby();
    }
  } catch (error) {
    byId("room-browser").hidden = true;
    if (inLounge) {
      status("entry-status", "Lounge4P 계정에 연결하지 못했어요. 놀이터에서 다시 열어 주세요.", true);
      status("hall-status", "게임에 연결되면 추천 그림을 볼 수 있어요.");
      return;
    }
    const unavailable = !hasHubAuth();
    status("entry-status", unavailable ? "미니게임 로그인을 불러오지 못했어요. 그림 릴레이를 새 창에서 열어 주세요."
      : error.message || "공용 계정에 연결하지 못했어요. 새로고침해 주세요.", true);
    if (unavailable || window.top !== window) {
      const link = node("a", "그림 릴레이 새 창에서 열기", "button secondary");
      link.href = gameURL.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      byId("entry-status").after(link);
    }
    status("hall-status", "게임에 연결되면 추천 그림을 볼 수 있어요.");
  }
}

void boot();
