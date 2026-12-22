"use client";

// 전역 저장소: /dashboard 아래의 모든 화면이 같은 라인 데이터를 여기서 읽습니다.
import { createContext, useContext } from "react";
import type { Line } from "@/lib/lines";

const LineStoreContext = createContext<Line[] | null>(null);

export function LineStoreProvider({ lines, children }: { lines: Line[]; children: React.ReactNode }) {
  return <LineStoreContext.Provider value={lines}>{children}</LineStoreContext.Provider>;
}

export function useLines() {
  const lines = useContext(LineStoreContext);
  if (!lines) throw new Error("useLines는 LineStoreProvider 안에서만 쓸 수 있습니다.");
  return lines;
}
