"use client";

import { getStatus, isTempOut, signed, STATUS_LABEL, YIELD_TARGET } from "@/lib/lines";
import { useLines } from "@/store/line-store";
import { StatusBadge } from "./StatusBadge";

export function LineDetail({ id }: { id: string }) {
  const line = useLines().find((l) => l.id === id);
  if (!line) return null;

  const rows = [
    ["설비", line.equipment],
    ["수율", `${line.yield.toFixed(1)}% (목표 대비 ${signed(line.yield - YIELD_TARGET)}%p)`],
    ["온도", `${line.temp.toFixed(1)}℃ (편차 ${signed(line.temp - line.setpoint)}${isTempOut(line) ? ", 범위 초과" : ""})`],
    ["설정 온도", `${line.setpoint}℃ (허용 ±${line.tolerance})`],
  ];

  return (
    <>
      <h1 className="mb-2 text-2xl font-bold">
        {line.name} {line.process}
      </h1>
      <p className="mb-6">
        <StatusBadge level={getStatus(line)} />
      </p>
      <dl className="mb-4 rounded-lg border border-line bg-surface px-5">
        {rows.map(([term, value]) => (
          <div key={term} className="flex gap-4 border-b border-line py-3.5 last:border-b-0">
            <dt className="w-24 shrink-0 text-sub">{term}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-2 font-bold">알람 {line.alarms.length}건</h2>
        {line.alarms.length === 0 && <p className="text-sub">발생 중인 알람이 없습니다.</p>}
        <ul>
          {line.alarms.map((a) => (
            <li key={a.message} className="py-1">
              <StatusBadge level={a.level} text={`${STATUS_LABEL[a.level]}: ${a.message}`} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
