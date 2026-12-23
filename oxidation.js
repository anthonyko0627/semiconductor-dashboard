// 산화 공정 모니터링(#12)과 설비·기준값 관리(#13) 화면
const $ = (selector) => document.querySelector(selector);
const METHOD = { dry: "건식", wet: "습식" };
const ITEM = { thickness: "막 두께", temperature: "온도", nonuniformity: "비균일도" };
const STAGE = { heating: "승온", oxidizing: "산화", cooling: "냉각", inspection: "검사" };
const LEVEL = { normal: "정상", warning: "주의", danger: "위험", unknown: "판정 대기" };
const POSITION = { inlet: "입구", middle: "중앙", outlet: "출구" };

let data = null;
let selected = null;

// DB에서 온 글자는 HTML로 해석되지 않게 바꿉니다.
const esc = (value) => String(value ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const badge = (level) => `<span class="level level-${level}">${LEVEL[level]}</span>`;
const time = (at) => at ? new Date(at).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour12: false }) : "—";
const fixed = (value, digits = 1) => value === null || value === undefined ? "—" : Number(value).toFixed(digits);
const latest = (id) => data.batches.find((b) => b.equipment_id === id);

// 정상 범위 띠가 있는 작은 SVG 그래프
function frame(min, max, content, band, label) {
  const y = (v) => 180 - ((v - min) / (max - min)) * 160;
  const shade = band ? `<rect class="band" x="50" width="540" y="${y(band[1])}" height="${y(band[0]) - y(band[1])}"/>` : "";
  const axis = [min, (min + max) / 2, max]
    .map((v) => `<text x="44" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 10) / 10}</text>`).join("");
  return `<svg viewBox="0 0 600 210" role="img" aria-label="${esc(label)}">${shade}${axis}${content(y)}</svg>`;
}

function renderFurnaces() {
  $("#furnaces").innerHTML = data.equipment.map((e) => {
    const b = latest(e.equipment_id);
    if (!b) return `<article class="card"><h2>${esc(e.name)}</h2><p class="note">최근 2시간의 배치가 없습니다.</p></article>`;
    const point = b.points.at(-1);
    const open = data.alarms.filter((a) => a.equipment_id === e.equipment_id && !a.cleared_at);
    const danger = open.filter((a) => a.level === "danger").length;
    return `<button class="card furnace" data-id="${esc(e.equipment_id)}" aria-pressed="${e.equipment_id === selected}">
      <h2>${esc(e.name)} ${badge(b.level)}</h2>
      <p>${open.length ? `${badge(danger ? "danger" : "warning")} 진행 중 알람 ${open.length}건 (위험 ${danger})` : "진행 중 알람 없음"}</p>
      <p><strong>${METHOD[b.method]} 산화 · ${point ? STAGE[point.stage] : "대기"}</strong></p>
      <progress max="570" value="${point?.elapsed ?? 0}" aria-label="배치 진행률"></progress>
      <p class="note">${esc(b.batch_id)} · 시작 ${time(b.started_at)}</p>
      <p>온도 ${fixed(point?.temp)} °C · 가스 ${fixed(point?.flow, 2)} L/min${point?.recovered ? " · 복구됨" : ""}</p>
    </button>`;
  }).join("");
}

function renderTemperature(batch) {
  const rule = batch?.rules.temperature;
  if (!batch?.points.length || !rule) {
    $("#temp-caption").textContent = "";
    $("#temp-chart").innerHTML = '<p class="note">표시할 온도 데이터가 없습니다.</p>';
    return;
  }
  const target = Number(rule.target);
  const limit = Number(rule.normal_limit);
  $("#temp-caption").textContent = `${batch.batch_id} · 산화 유지 구간 판정: ${LEVEL[batch.temperature]} · 정상 범위 ${target - limit}–${target + limit} °C`;
  const temps = batch.points.map((p) => p.temp);
  const min = Math.floor(Math.min(...temps, target - 30) / 50) * 50;
  const max = Math.ceil(Math.max(...temps, target + 30) / 50) * 50;
  const x = (p) => 50 + (p.elapsed / 570) * 540;
  $("#temp-chart").innerHTML = frame(min, max, (y) =>
    `<polyline class="series" points="${batch.points.map((p) => `${x(p)},${y(p.temp)}`).join(" ")}"/>` +
    batch.points.map((p) => `<circle class="dot-${p.level ?? "normal"}" cx="${x(p)}" cy="${y(p.temp)}" r="3"><title>${time(p.at)} ${p.temp} °C</title></circle>`).join("") +
    '<text x="50" y="200">시작</text><text x="590" y="200" text-anchor="end">9분 30초</text>',
  [target - limit, target + limit], "확산로 온도 추이");
}

function renderPositions(batch) {
  const rule = batch?.rules.thickness;
  if (!batch || !rule) {
    $("#position-caption").textContent = "";
    $("#position-chart").innerHTML = '<p class="note">검사가 끝난 배치가 없습니다.</p>';
    return;
  }
  const target = Number(rule.target);
  const delta = (target * Number(rule.normal_limit)) / 100;
  $("#position-caption").textContent = `${batch.batch_id} · ${METHOD[batch.method]} 목표 ${target} nm · 정상 ${target - delta}–${target + delta} nm · 비균일도 ${fixed(batch.nonuniformity.value, 2)}% ${LEVEL[batch.nonuniformity.level]}`;
  // 차이가 보이도록 목표 ±10% 구간을 확대해 그립니다.
  const min = target * 0.9;
  const max = target * 1.1;
  $("#position-chart").innerHTML = frame(min, max, (y) => batch.positions.map((p, i) => {
    const x = 110 + i * 170;
    const top = y(Math.min(max, Math.max(min, p.value ?? min)));
    return `<rect class="bar-${p.level}" x="${x}" y="${top}" width="80" height="${180 - top}"/>
      <text x="${x + 40}" y="${top - 6}" text-anchor="middle">${fixed(p.value)} ${LEVEL[p.level]}</text>
      <text x="${x + 40}" y="200" text-anchor="middle">${POSITION[p.position]}</text>`;
  }).join(""), [target - delta, target + delta], "위치별 산화막 두께 비교");
}

function renderTrend() {
  const done = data.batches.filter((b) => b.equipment_id === selected && b.complete && b.rules.thickness).reverse();
  if (!done.length) {
    $("#trend-chart").innerHTML = '<p class="note">검사가 끝난 배치가 없습니다.</p>';
    return;
  }
  // 건식과 습식은 목표가 달라서 목표 대비 비율로 겹쳐 그립니다.
  const values = done.map((b) =>
    (b.positions.reduce((sum, p) => sum + p.value, 0) / 3 / Number(b.rules.thickness.target)) * 100);
  const x = (i) => 50 + (done.length === 1 ? 270 : (i / (done.length - 1)) * 540);
  const min = Math.floor(Math.min(94, ...values));
  const max = Math.ceil(Math.max(106, ...values));
  $("#trend-chart").innerHTML = frame(min, max, (y) =>
    `<polyline class="series" points="${values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/>` +
    done.map((b, i) => `<circle class="dot-${b.level}" cx="${x(i)}" cy="${y(values[i])}" r="4"><title>${esc(b.batch_id)} ${METHOD[b.method]} ${values[i].toFixed(1)}%</title></circle>`).join("") +
    `<text x="50" y="200">${time(done[0].started_at)}</text><text x="590" y="200" text-anchor="end">${time(done.at(-1).started_at)}</text>`,
  [97, 103], "산화막 두께 추이");
}

function renderTables() {
  const batches = data.batches.filter((b) => b.equipment_id === selected);
  $("#batches").innerHTML = batches.map((b) => `<tr>
    <td>${esc(b.batch_id)}</td><td>${METHOD[b.method]}</td>
    ${b.positions.map((p) => `<td>${fixed(p.value)} ${p.value === null ? "" : badge(p.level)}</td>`).join("")}
    <td>${fixed(b.nonuniformity.value, 2)}${b.nonuniformity.value === null ? "" : "% " + badge(b.nonuniformity.level)}</td>
    <td>${badge(b.temperature)}</td>
    <td>${badge(b.level)}${b.defect ? " 불량" : ""}${b.complete ? "" : " (검사 전)"}</td>
  </tr>`).join("") || '<tr><td colspan="8">데이터가 없습니다.</td></tr>';

  $("#alarms").innerHTML = data.alarms.map((a) => `<tr>
    <td>${badge(a.level)}</td>
    <td>${esc(a.equipment_id)} · ${METHOD[a.method]}</td>
    <td>${ITEM[a.item]}${a.position ? ` (${POSITION[a.position]})` : ""}</td>
    <td>${fixed(a.value, 2)} ${a.item === "temperature" ? "°C" : a.item === "thickness" ? "nm" : "%"}</td>
    <td>${time(a.raised_at)}</td>
    <td>${a.cleared_at ? time(a.cleared_at) : "<strong>진행 중</strong>"}</td>
  </tr>`).join("") || '<tr><td colspan="6">알람이 없습니다.</td></tr>';
}

function renderCriteria() {
  const equipment = data.equipment.find((e) => e.equipment_id === selected);
  $("#equipment-info").textContent = equipment ? `${equipment.name} (${equipment.equipment_id}): ${equipment.description}` : "";
  // criteria는 새 버전부터 오므로 방식·항목별 첫 행이 최신입니다.
  const current = new Map();
  for (const c of data.criteria) {
    const key = `${c.method}|${c.item}`;
    if (c.equipment_id === selected && !current.has(key)) current.set(key, c);
  }
  $("#criteria").innerHTML = [...current.values()]
    .sort((a, b) => `${a.method}${a.item}`.localeCompare(`${b.method}${b.item}`))
    .map((c) => `<tr><td>${METHOD[c.method]}</td><td>${ITEM[c.item]}</td>
      <td>${c.target === null ? "—" : `${Number(c.target)} ${c.item === "temperature" ? "°C" : "nm"}`}</td>
      <td>${Number(c.normal_limit)} ${esc(c.unit)}</td><td>${Number(c.warning_limit)} ${esc(c.unit)}</td>
      <td>v${c.version}</td><td>${esc(c.changed_by)} · ${esc(c.reason)}</td></tr>`).join("");
}

function render() {
  selected ??= data.equipment[0]?.equipment_id ?? null;
  const mine = data.batches.filter((b) => b.equipment_id === selected);
  renderFurnaces();
  renderTemperature(mine[0]);
  renderPositions(mine.find((b) => b.complete));
  renderTrend();
  renderTables();
  renderCriteria();
}

function status(state, text) {
  $("#source-box").dataset.state = state;
  $("#source").textContent = text;
}

async function load() {
  try {
    const response = await fetch("/api/oxidation", { cache: "no-store" });
    if (!response.ok) throw new Error(response.status);
    data = await response.json();
    render();
    status("online", "Supabase · 가상 데이터");
  } catch {
    // 가짜 값으로 채우지 않고, 마지막으로 받은 값이 있으면 그대로 둡니다.
    status("offline", data ? "갱신 실패 · 이전 값 표시 중" : "DB에 연결하지 못했습니다");
  }
}

$("#furnaces").addEventListener("click", (event) => {
  const card = event.target.closest("[data-id]");
  if (!card) return;
  selected = card.dataset.id;
  render();
});
$("#refresh").addEventListener("click", load);

const form = $("#criteria-form");
// elements.item은 컬렉션의 기본 메서드라서 namedItem으로 찾습니다.
const itemSelect = form.elements.namedItem("item");
itemSelect.addEventListener("change", () => {
  const none = itemSelect.value === "nonuniformity";
  form.elements.namedItem("target").disabled = none;
  if (none) form.elements.namedItem("target").value = "";
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = $("#form-message");
  if (!selected) return;
  const { token, ...body } = Object.fromEntries(new FormData(form));
  try {
    const response = await fetch("/api/oxidation", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Token": token },
      body: JSON.stringify({ ...body, equipment_id: selected }),
    });
    const result = await response.json();
    const errors = {
      unauthorized: "관리자 토큰이 맞지 않습니다.",
      editing_disabled: "서버에 ADMIN_TOKEN이 없어 수정할 수 없습니다.",
      invalid_criteria: "입력값을 확인하세요. 정상 한계는 주의 한계보다 작아야 합니다.",
    };
    message.textContent = response.ok
      ? `v${result.version}으로 저장했습니다.`
      : errors[result.error] ?? "저장하지 못했습니다.";
    if (response.ok) load();
  } catch {
    message.textContent = "저장하지 못했습니다.";
  }
});

load();
setInterval(() => { if (!document.hidden) load(); }, 30000);
