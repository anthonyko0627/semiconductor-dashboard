import { STATUS_LABEL, type StatusLevel } from "@/lib/lines";

const ICON: Record<StatusLevel, { path: string; color: string }> = {
  good: { path: "M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0Zm-1 11.6L3.6 8.2 5 6.8l2 2 4-4 1.4 1.4Z", color: "fill-good" },
  warning: { path: "M8 1 0 15h16ZM7 6h2v4H7Zm0 5h2v2H7Z", color: "fill-warning" },
  critical: { path: "M5 0h6l5 5v6l-5 5H5l-5-5V5Zm2 3v6h2V3Zm0 8v2h2v-2Z", color: "fill-critical" },
};

export function StatusBadge({ level, text = STATUS_LABEL[level] }: { level: StatusLevel; text?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap ${level === "critical" ? "font-semibold" : ""}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true" className={`size-4 shrink-0 ${ICON[level].color}`}>
        <path d={ICON[level].path} fillRule="evenodd" />
      </svg>
      {text}
    </span>
  );
}
