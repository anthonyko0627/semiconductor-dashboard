"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLines } from "@/store/line-store";

export function Sidebar() {
  const pathname = usePathname();
  const lines = useLines();
  const items = [
    { href: "/dashboard", label: "전체 현황" },
    ...lines.map((l) => ({ href: `/dashboard/lines/${l.id}`, label: `${l.name} ${l.process}` })),
    { href: "/dashboard/equipment", label: "설비" },
  ];

  return (
    <nav
      aria-label="대시보드 메뉴"
      className="border-b border-line bg-surface p-3 md:w-52 md:shrink-0 md:border-r md:border-b-0 md:p-4"
    >
      <ul className="flex flex-wrap gap-1 md:flex-col">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              className="block rounded-md px-3 py-2 text-[15px] text-sub hover:bg-page aria-[current=page]:bg-page aria-[current=page]:font-semibold aria-[current=page]:text-ink"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
