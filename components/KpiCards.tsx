"use client";

import { countAlarms, isTempOut, YIELD_TARGET, type Line, type StatusLevel } from "@/lib/lines";
import { useLines } from "@/store/line-store";
import { StatusBadge } from "./StatusBadge";

type Kpi = { label: string; value: string; unit: string; level: StatusLevel; detail: string };

function getKpis(LINES: Line[]): Kpi[] {
  const average = LINES.reduce((sum, l) => sum + l.yield, 0) / LINES.length;
  const gap = average - YIELD_TARGET;
  const outLines = LINES.filter(isTempOut);
  const total = LINES.reduce((sum, l) => sum + l.alarms.length, 0);
  const critical = LINES.reduce((sum, l) => sum + countAlarms(l, "critical"), 0);

  return [
    {
      label: "평균 수율",
      value: average.toFixed(1),
      unit: "%",
      level: gap >= 0 ? "good" : "warning",
      detail: `목표 ${YIELD_TARGET}%보다 ${Math.abs(gap).toFixed(1)}%p ${gap >= 0 ? "높음" : "낮음"}`,
    },
    {
      label: "온도 이탈 라인",
      value: String(outLines.length),
      unit: `/ ${LINES.length}개`,
      level: outLines.length ? "critical" : "good",
      detail: outLines.length ? `${outLines.map((l) => l.name).join(", ")} 허용 범위 초과` : "모두 허용 범위 안",
    },
    {
      label: "발생 중인 알람",
      value: String(total),
      unit: "건",
      level: critical ? "critical" : total ? "warning" : "good",
      detail: total ? `위험 ${critical}건, 주의 ${total - critical}건` : "알람 없음",
    },
  ];
}

export function KpiCards() {
  const lines = useLines();

  return (
    <section aria-label="핵심 지표" className="mb-4 grid gap-3 md:grid-cols-3 md:gap-4">
      {getKpis(lines).map((kpi) => (
        <article key={kpi.label} className="rounded-lg border border-line bg-surface p-4 md:p-5">
          <h2 className="text-sm text-sub">{kpi.label}</h2>
          <p className="my-1 text-[32px] leading-tight font-semibold md:text-[40px]">
            {kpi.value}
            <span className="ml-1 text-lg font-normal text-sub">{kpi.unit}</span>
          </p>
          <p className="text-sm">
            <StatusBadge level={kpi.level} text={kpi.detail} />
          </p>
        </article>
      ))}
    </section>
  );
}
