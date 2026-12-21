"use client";

import { useEffect, useState } from "react";

// 사용하는 PC의 현재 시각을 1초마다 갱신합니다.
export function Clock() {
  // 서버에서는 비워 두고 브라우저에서 채워, 서버와 화면의 시각이 어긋나지 않게 합니다.
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (!now) return null;

  const two = (n: number) => String(n).padStart(2, "0");
  const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const time = `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;

  return (
    <time dateTime={now.toISOString()} className="text-lg font-semibold tabular-nums">
      {date} ({"일월화수목금토"[now.getDay()]}) {time}
    </time>
  );
}
