// 서버 전용: 라인 데이터를 Supabase에서 읽습니다.
import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { cache } from "react";
import { LINES, type Line } from "@/lib/lines";

export const getLines = cache(async (): Promise<{ lines: Line[]; isExample: boolean }> => {
  // 빌드할 때 미리 만들지 않고, 요청이 올 때마다 읽습니다.
  await connection();

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  // 접속 정보를 아직 넣지 않았으면 예시 데이터를 보여 줍니다.
  if (!url && !key) return { lines: LINES, isExample: true };
  if (!url || !key) throw new Error("SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY를 모두 설정해야 합니다.");

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("lines")
    .select("id, name, process, equipment, yield_rate, temp, setpoint, tolerance, alarms(level, message)")
    .order("id")
    .order("id", { referencedTable: "alarms" });
  if (error) throw new Error(`Supabase 조회 실패: ${error.message}`);
  // 테이블이 비었거나 읽기 정책이 없으면 오류 없이 0건이 옵니다.
  if (data.length === 0) throw new Error("라인 데이터가 없습니다. supabase/schema.sql을 실행했는지 확인하세요.");

  const lines = data.map(({ yield_rate, ...row }) => ({ ...row, yield: yield_rate }) as Line);
  return { lines, isExample: false };
});
