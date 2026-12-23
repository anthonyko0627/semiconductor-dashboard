const test = require("node:test");
const assert = require("node:assert/strict");
const { judgeBatch, alarmHistory, parseCriteria } = require("../lib/oxidation");
const api = require("../api/oxidation");

const rule = (method, item, target, normal_limit, warning_limit, version = 1, effective_from = "2026-01-01T00:00:00Z") =>
  ({ equipment_id: "FUR-01", method, item, target, normal_limit, warning_limit, version, effective_from });
const criteria = ["dry", "wet"].flatMap((method) => [
  rule(method, "thickness", method === "dry" ? 100 : 500, 3, 5),
  rule(method, "temperature", 1000, 5, 10),
  rule(method, "nonuniformity", null, 2, 4),
]);

// 문서의 검증 예시: 배치 번호가 시각 순서입니다.
function batch(n, method, values, temp = 1000, rules = criteria) {
  const at = (minute) => `2026-12-23T0${n}:0${minute}:00Z`;
  return judgeBatch(
    { batch_id: `B0${n}`, equipment_id: "FUR-01", method, started_at: at(0) },
    [{ measured_at: at(2), stage: "oxidizing", furnace_temp_c: temp, gas_flow_slm: 5 }],
    values.flatMap((value, i) => value === null ? [] :
      [{ position: ["inlet", "middle", "outlet"][i], oxide_thickness_nm: value, measured_at: at(9) }]),
    rules,
  );
}

test("건식 95·100·105 nm: 양 끝은 주의, 비균일도는 위험", () => {
  const b = batch(1, "dry", [95, 100, 105]);
  assert.deepEqual(b.positions.map((p) => p.level), ["warning", "normal", "warning"]);
  assert.equal(b.nonuniformity.level, "danger");
  assert.equal(b.defect, true);
});

test("경계값은 낮은 등급이고, 습식 기준은 따로 적용한다", () => {
  assert.deepEqual(batch(1, "dry", [97, 100, 103]).positions.map((p) => p.level), ["normal", "normal", "normal"]);
  const wet = batch(2, "wet", [490, 500, 510], 1011);
  assert.equal(wet.nonuniformity.level, "normal");
  assert.equal(wet.temperature, "danger");
  assert.equal(wet.defect, false); // 온도 이상만으로는 제품 불량이 아닙니다.
});

test("빠진 위치는 0으로 채우지 않고 판정 대기로 둔다", () => {
  const b = batch(1, "dry", [95, 100, null]);
  assert.equal(b.complete, false);
  assert.equal(b.nonuniformity.value, null);
  assert.equal(b.positions[2].level, "unknown");
  assert.equal(b.level, "warning");
});

test("알람은 같은 방식의 다음 정상값에서만 해제된다", () => {
  const alarms = alarmHistory([
    batch(1, "dry", [95, 100, 105]),
    batch(2, "wet", [490, 500, 510]),
    batch(3, "dry", [99, 100, 101]),
  ]);
  assert.equal(alarms.length, 3);
  assert.ok(alarms.every((a) => a.batch_id === "B01" && a.cleared_at === "2026-12-23T03:09:00Z"));
  const held = alarmHistory([batch(1, "dry", [95, 100, 105]), batch(2, "wet", [500, 500, 500]), batch(3, "dry", [95, 100, 105])]);
  assert.equal(held.length, 3); // 지속되면 새 알람을 만들지 않습니다.
  assert.ok(held.every((a) => a.cleared_at === null));
});

test("새 기준 버전은 그 뒤에 시작한 배치에만 적용한다", () => {
  const rules = [...criteria, rule("dry", "thickness", 100, 6, 8, 2, "2026-12-23T02:00:00Z")];
  assert.equal(batch(1, "dry", [95, 100, 100], 1000, rules).positions[0].level, "warning");
  assert.equal(batch(3, "dry", [95, 100, 100], 1000, rules).positions[0].level, "normal");
});

test("기준값 입력 검사", () => {
  const body = { equipment_id: "FUR-01", method: "dry", item: "thickness", target: "100",
    normal_limit: "3", warning_limit: "5", changed_by: "담당자", reason: "조정" };
  assert.equal(parseCriteria(body).unit, "%");
  assert.equal(parseCriteria({ ...body, warning_limit: "3" }), null);
  assert.equal(parseCriteria({ ...body, target: "" }), null);
  assert.equal(parseCriteria({ ...body, method: "both" }), null);
  assert.equal(parseCriteria({ ...body, reason: " " }), null);
});

test("저장은 관리자 토큰이 있어야 한다", async () => {
  const before = [process.env.ADMIN_TOKEN, process.env.DATABASE_URL];
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { return body; } };
  try {
    delete process.env.ADMIN_TOKEN;
    delete process.env.DATABASE_URL;
    await api({ method: "POST", headers: {} }, res);
    assert.equal(res.code, 403);
    process.env.ADMIN_TOKEN = "test-only-token";
    await api({ method: "POST", headers: { "x-admin-token": "wrong" } }, res);
    assert.equal(res.code, 401);
    await api({ method: "POST", headers: { "x-admin-token": "test-only-token" }, body: {} }, res);
    assert.equal(res.code, 400);
    assert.deepEqual(await api({ method: "GET", headers: {} }, res), { error: "not_configured" });
  } finally {
    for (const [name, value] of [["ADMIN_TOKEN", before[0]], ["DATABASE_URL", before[1]]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
