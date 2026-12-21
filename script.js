"use strict";

// 시안용 예시 데이터입니다. 이 값만 바꾸면 카드와 표가 함께 바뀝니다.
const YIELD_TARGET = 92; // 목표 수율(%)

// temp: 현재 온도, setpoint: 설정 온도, tolerance: 허용 편차 (모두 ℃)
const LINES = [
  { name: "라인 1", process: "포토", yield: 96.2, temp: 110.4, setpoint: 110, tolerance: 1,
    alarms: [] },
  { name: "라인 2", process: "식각", yield: 93.5, temp: 61.2, setpoint: 60, tolerance: 2,
    alarms: [{ level: "warning", message: "챔버 압력 변동" }] },
  { name: "라인 3", process: "증착", yield: 88.7, temp: 407.8, setpoint: 400, tolerance: 5,
    alarms: [
      { level: "critical", message: "챔버 온도 상한 초과" },
      { level: "critical", message: "막 두께 규격 이탈" },
      { level: "warning", message: "가스 유량 편차" },
    ] },
  { name: "라인 4", process: "확산", yield: 95.1, temp: 900.9, setpoint: 900, tolerance: 3,
    alarms: [] },
];

const STATUS = {
  good: { label: "정상", icon: "M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0Zm-1 11.6L3.6 8.2 5 6.8l2 2 4-4 1.4 1.4Z" },
  warning: { label: "주의", icon: "M8 1 0 15h16ZM7 6h2v4H7Zm0 5h2v2H7Z" },
  critical: { label: "위험", icon: "M5 0h6l5 5v6l-5 5H5l-5-5V5Zm2 3v6h2V3Zm0 8v2h2v-2Z" },
};

const isTempOut = (line) => Math.abs(line.temp - line.setpoint) > line.tolerance;
const countAlarms = (line, level) => line.alarms.filter((a) => a.level === level).length;
const sum = (values) => values.reduce((total, v) => total + v, 0);

function getStatus(line) {
  if (isTempOut(line) || countAlarms(line, "critical") > 0) return "critical";
  if (line.alarms.length > 0 || line.yield < YIELD_TARGET) return "warning";
  return "good";
}

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function statusBadge(level, text = STATUS[level].label) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", STATUS[level].icon);
  path.setAttribute("fill-rule", "evenodd");
  svg.append(path);
  return el("span", `status status-${level}`, svg, text);
}

function kpiCard(label, value, unit, level, detail) {
  return el("article", "kpi",
    el("h2", "kpi-label", label),
    el("p", "kpi-value", String(value), el("span", "kpi-unit", unit)),
    el("p", "kpi-detail", statusBadge(level, detail)));
}

function renderKpis() {
  const average = sum(LINES.map((l) => l.yield)) / LINES.length;
  const gap = average - YIELD_TARGET;
  const outLines = LINES.filter(isTempOut);
  const total = sum(LINES.map((l) => l.alarms.length));
  const critical = sum(LINES.map((l) => countAlarms(l, "critical")));

  document.getElementById("kpi-grid").append(
    kpiCard("평균 수율", average.toFixed(1), "%", gap >= 0 ? "good" : "warning",
      `목표 ${YIELD_TARGET}%보다 ${Math.abs(gap).toFixed(1)}%p ${gap >= 0 ? "높음" : "낮음"}`),
    kpiCard("온도 이탈 라인", outLines.length, `/ ${LINES.length}개`,
      outLines.length ? "critical" : "good",
      outLines.length ? `${outLines.map((l) => l.name).join(", ")} 허용 범위 초과` : "모두 허용 범위 안"),
    kpiCard("발생 중인 알람", total, "건", critical ? "critical" : total ? "warning" : "good",
      total ? `위험 ${critical}건, 주의 ${total - critical}건` : "알람 없음"));
}

function yieldCell(line) {
  const fill = el("div", "yield-fill");
  fill.style.width = `${line.yield}%`;
  const target = el("div", "yield-target");
  target.style.left = `${YIELD_TARGET}%`;
  const bar = el("div", "yield-bar", fill, target);
  bar.setAttribute("aria-hidden", "true");
  const gap = line.yield - YIELD_TARGET;
  bar.title = `수율 ${line.yield.toFixed(1)}%, 목표 대비 ${gap >= 0 ? "+" : "−"}${Math.abs(gap).toFixed(1)}%p`;
  return el("td", "", el("div", "yield", el("span", "yield-value", `${line.yield.toFixed(1)}%`), bar));
}

function tempCell(line) {
  const diff = line.temp - line.setpoint;
  const text = `편차 ${diff >= 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)}`;
  return el("td", "num", `${line.temp.toFixed(1)}℃`,
    el("span", "sub", isTempOut(line) ? `${text}, 범위 초과` : text));
}

function alarmCell(line) {
  if (line.alarms.length === 0) return el("td", "", "없음");
  return el("td", "", `${line.alarms.length}건`,
    ...line.alarms.map((a) => el("span", "sub", `${STATUS[a.level].label}: ${a.message}`)));
}

function renderTable() {
  document.getElementById("target-label").textContent = `목표 수율 ${YIELD_TARGET}%`;
  document.getElementById("line-rows").append(...LINES.map((line) => {
    const name = el("th", "", line.name, el("span", "sub", line.process));
    name.scope = "row";
    return el("tr", "",
      name,
      el("td", "", statusBadge(getStatus(line))),
      yieldCell(line),
      tempCell(line),
      el("td", "num", `${line.setpoint}℃`, el("span", "sub", `허용 ±${line.tolerance}`)),
      alarmCell(line));
  }));
}

// 오른쪽 위 시계: 사용하는 PC의 현재 시각을 1초마다 갱신합니다.
function renderClock() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, "0");
  const day = "일월화수목금토"[now.getDay()];
  const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const time = `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
  const clock = document.getElementById("clock");
  clock.textContent = `${date} (${day}) ${time}`;
  clock.dateTime = now.toISOString();
}

renderKpis();
renderTable();
renderClock();
setInterval(renderClock, 1000);
