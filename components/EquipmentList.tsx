"use client";

import Link from "next/link";
import { getStatus } from "@/lib/lines";
import { useLines } from "@/store/line-store";
import { StatusBadge } from "./StatusBadge";

export function EquipmentList() {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {useLines().map((line) => (
        <li key={line.id} className="rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-1 font-bold">{line.equipment}</h2>
          <p className="mb-2 text-sm text-sub">
            <Link href={`/dashboard/lines/${line.id}`} className="underline underline-offset-4">
              {line.name}
            </Link>{" "}
            · {line.process} 공정 · 현재 {line.temp.toFixed(1)}℃
          </p>
          <StatusBadge level={getStatus(line)} />
        </li>
      ))}
    </ul>
  );
}
