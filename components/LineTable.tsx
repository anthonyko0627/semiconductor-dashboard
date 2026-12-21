"use client";

import Link from "next/link";
import { getStatus, isTempOut, signed, STATUS_LABEL, YIELD_TARGET, type Line } from "@/lib/lines";
import { useLines } from "@/store/line-store";
import { StatusBadge } from "./StatusBadge";

const CELL = "border-t border-line px-4 py-3.5 text-left md:px-5";
const HEAD = "border-t border-line px-4 py-2.5 text-[13px] font-medium text-sub md:px-5";
const SUB = "block text-[13px] font-normal text-sub";

function YieldCell({ line }: { line: Line }) {
  return (
    <td className={CELL}>
      <div className="flex items-center gap-3">
        <span className="min-w-[52px]">{line.yield.toFixed(1)}%</span>
        <div
          aria-hidden="true"
          title={`수율 ${line.yield.toFixed(1)}%, 목표 대비 ${signed(line.yield - YIELD_TARGET)}%p`}
          className="relative h-2 w-[140px] rounded bg-line"
        >
          <div className="h-full rounded-r bg-bar" style={{ width: `${line.yield}%` }} />
          <div className="absolute -top-1 h-4 w-0.5 bg-ink" style={{ left: `${YIELD_TARGET}%` }} />
        </div>
      </div>
    </td>
  );
}

export function LineTable() {
  const lines = useLines();

  return (
    <section aria-labelledby="table-title" className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4">
        <h2 id="table-title" className="text-[17px] font-bold">라인별 현황</h2>
        <p className="flex items-center gap-2 text-sm text-sub">
          <span aria-hidden="true" className="h-3.5 w-0.5 bg-ink" />
          목표 수율 {YIELD_TARGET}%
        </p>
      </div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="table-title">
        <table className="w-full min-w-[860px] border-collapse text-[15px] tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={`${HEAD} text-left`}>라인</th>
              <th scope="col" className={`${HEAD} text-left`}>상태</th>
              <th scope="col" className={`${HEAD} text-left`}>수율</th>
              <th scope="col" className={`${HEAD} text-right`}>온도</th>
              <th scope="col" className={`${HEAD} text-right`}>설정 온도</th>
              <th scope="col" className={`${HEAD} text-left`}>알람</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.name}>
                <th scope="row" className={`${CELL} font-semibold whitespace-nowrap`}>
                  <Link href={`/dashboard/lines/${line.id}`} className="underline underline-offset-4">
                    {line.name}
                  </Link>
                  <span className={SUB}>{line.process}</span>
                </th>
                <td className={CELL}>
                  <StatusBadge level={getStatus(line)} />
                </td>
                <YieldCell line={line} />
                <td className={`${CELL} !text-right`}>
                  {line.temp.toFixed(1)}℃
                  <span className={SUB}>
                    편차 {signed(line.temp - line.setpoint)}
                    {isTempOut(line) && ", 범위 초과"}
                  </span>
                </td>
                <td className={`${CELL} !text-right`}>
                  {line.setpoint}℃<span className={SUB}>허용 ±{line.tolerance}</span>
                </td>
                <td className={CELL}>
                  {line.alarms.length ? `${line.alarms.length}건` : "없음"}
                  {line.alarms.map((a) => (
                    <span key={a.message} className={SUB}>
                      {STATUS_LABEL[a.level]}: {a.message}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
