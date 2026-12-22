// 타입과 상태 판단 규칙. LINES는 Supabase를 연결하지 않았을 때 보여 주는 예시 데이터입니다.
export const YIELD_TARGET = 92; // 목표 수율(%)

export type StatusLevel = "good" | "warning" | "critical";

export type Alarm = { level: "warning" | "critical"; message: string };

export type Line = {
  id: string; // 주소에 쓰는 번호: /dashboard/lines/2
  name: string;
  process: string;
  equipment: string;
  yield: number;
  temp: number; // 현재 온도(℃)
  setpoint: number; // 설정 온도(℃)
  tolerance: number; // 허용 편차(℃)
  alarms: Alarm[];
};

export const STATUS_LABEL: Record<StatusLevel, string> = {
  good: "정상",
  warning: "주의",
  critical: "위험",
};

export const LINES: Line[] = [
  { id: "1", equipment: "노광기", name: "라인 1", process: "포토", yield: 96.2, temp: 110.4, setpoint: 110, tolerance: 1, alarms: [] },
  { id: "2", equipment: "식각 장비", name: "라인 2", process: "식각",yield: 93.5, temp: 61.2, setpoint: 60, tolerance: 2,
    alarms: [{ level: "warning", message: "챔버 압력 변동" }] },
  { id: "3", equipment: "증착 장비", name: "라인 3", process: "증착",yield: 88.7, temp: 407.8, setpoint: 400, tolerance: 5,
    alarms: [
      { level: "critical", message: "챔버 온도 상한 초과" },
      { level: "critical", message: "막 두께 규격 이탈" },
      { level: "warning", message: "가스 유량 편차" },
    ] },
  { id: "4", equipment: "확산로", name: "라인 4", process: "확산",yield: 95.1, temp: 900.9, setpoint: 900, tolerance: 3, alarms: [] },
];

export const isTempOut = (line: Line) => Math.abs(line.temp - line.setpoint) > line.tolerance;

export const countAlarms = (line: Line, level: Alarm["level"]) =>
  line.alarms.filter((a) => a.level === level).length;

export function getStatus(line: Line): StatusLevel {
  if (isTempOut(line) || countAlarms(line, "critical") > 0) return "critical";
  if (line.alarms.length > 0 || line.yield < YIELD_TARGET) return "warning";
  return "good";
}

export const signed = (value: number) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(1)}`;
