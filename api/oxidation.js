const { createHash, timingSafeEqual } = require("node:crypto");
const { openDatabase } = require("../lib/database");
const { parseCriteria, readOxidation, saveCriteria } = require("../lib/oxidation");

// 해시끼리 비교해 길이나 일치 위치가 응답 시간에 드러나지 않게 합니다.
const digest = (value) => createHash("sha256").update(String(value ?? "")).digest();
const isAdmin = (given) => timingSafeEqual(digest(given), digest(process.env.ADMIN_TOKEN));

let pool;
module.exports = async function oxidation(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  let input;
  if (req.method === "POST") {
    // ADMIN_TOKEN이 없으면 저장 기능 전체를 끕니다.
    if (!process.env.ADMIN_TOKEN) return res.status(403).json({ error: "editing_disabled" });
    if (!isAdmin(req.headers["x-admin-token"])) return res.status(401).json({ error: "unauthorized" });
    try {
      input = parseCriteria(req.body);
    } catch {
      input = null; // 깨진 JSON
    }
    if (!input) return res.status(400).json({ error: "invalid_criteria" });
  }

  if (!process.env.DATABASE_URL) return res.status(503).json({ error: "not_configured" });
  try {
    pool ??= openDatabase(process.env.DATABASE_URL);
    if (input) return res.status(201).json({ version: await saveCriteria(pool, input) });
    return res.status(200).json({ source: "supabase", ...(await readOxidation(pool)) });
  } catch {
    return res.status(503).json({ error: "database_unavailable" });
  }
};
