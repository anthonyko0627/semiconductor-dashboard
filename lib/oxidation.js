// 산화 공정 판정(#11)과 조회. 판정 규칙은 docs/process-criteria.md를 따릅니다.
const POSITIONS = ["inlet", "middle", "outlet"];
const METHODS = ["dry", "wet"];
const ITEMS = ["thickness", "temperature", "nonuniformity"];
const UNITS = { thickness: "%", temperature: "°C", nonuniformity: "%" };
const RANK = { normal: 0, unknown: 1, warning: 2, danger: 3 };

const isNumber = (value) => value !== null && value !== "" && Number.isFinite(Number(value));
const worst = (levels) => levels.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "normal");

// 경계값은 낮은 등급에 넣습니다. 1e-9는 부동소수점 오차만 흡수합니다.
function grade(difference, rule) {
  if (!rule || !Number.isFinite(difference)) return "unknown";
  if (difference <= Number(rule.normal_limit) + 1e-9) return "normal";
  return difference <= Number(rule.warning_limit) + 1e-9 ? "warning" : "danger";
}

// 배치를 시작한 시각에 유효했던 가장 새 버전을 씁니다.
function pickRule(criteria, batch, item) {
  const started = new Date(batch.started_at).getTime();
  return criteria
    .filter((c) => c.equipment_id === batch.equipment_id && c.method === batch.method && c.item === item &&
      new Date(c.effective_from).getTime() <= started)
    .sort((a, b) => b.version - a.version)[0];
}

function judgeThickness(value, rule) {
  if (!rule || !isNumber(value) || Number(value) <= 0) return { deviation: null, level: "unknown" };
  const deviation = (Math.abs(Number(value) - Number(rule.target)) * 100) / Number(rule.target);
  return { deviation, level: grade(deviation, rule) };
}

function judgeTemperature(value, rule) {
  if (!rule || !isNumber(value)) return "unknown";
  return grade(Math.abs(Number(value) - Number(rule.target)), rule);
}

// 세 위치가 모두 있어야 계산합니다. 빠진 값을 0으로 채우지 않습니다.
function judgeUniformity(values, rule) {
  if (values.length !== 3 || !values.every((v) => isNumber(v) && Number(v) > 0)) {
    return { value: null, level: "unknown" };
  }
  const numbers = values.map(Number);
  const average = numbers.reduce((a, b) => a + b, 0) / 3;
  const value = ((Math.max(...numbers) - Math.min(...numbers)) * 100) / (2 * average);
  return { value, level: grade(value, rule) };
}

function judgeBatch(batch, signals, inspections, criteria) {
  const rules = Object.fromEntries(ITEMS.map((item) => [item, pickRule(criteria, batch, item)]));
  const ordered = [...signals].sort((a, b) => new Date(a.measured_at) - new Date(b.measured_at));
  const points = ordered.map((s) => ({
    at: s.measured_at,
    stage: s.stage,
    temp: Number(s.furnace_temp_c),
    flow: Number(s.gas_flow_slm),
    elapsed: s.elapsed_s,
    recovered: s.recovered,
    // 온도 판정은 산화 유지 구간에만 적용합니다.
    level: s.stage === "oxidizing" ? judgeTemperature(s.furnace_temp_c, rules.temperature) : null,
  }));
  const positions = POSITIONS.map((position) => {
    const row = inspections.find((i) => i.position === position);
    return {
      position,
      wafer_id: row?.wafer_id ?? null,
      lot_id: row?.lot_id ?? null,
      value: row ? Number(row.oxide_thickness_nm) : null,
      at: row?.measured_at ?? null,
      ...judgeThickness(row?.oxide_thickness_nm, rules.thickness),
    };
  });
  const complete = positions.every((p) => p.value !== null);
  const nonuniformity = judgeUniformity(positions.filter((p) => p.value !== null).map((p) => p.value),
    rules.nonuniformity);
  const held = points.filter((p) => p.level);
  const temperature = held.length ? worst(held.map((p) => p.level)) : "unknown";
  const inspected = positions.filter((p) => p.value !== null).map((p) => p.level);
  const level = worst([temperature, nonuniformity.level, ...inspected, complete ? "normal" : "unknown"]);
  // 불량은 완료된 검사의 품질 항목(두께, 비균일도)이 위험일 때만 셉니다.
  const defect = complete && [nonuniformity.level, ...inspected].includes("danger");
  return { ...batch, rules, points, positions, nonuniformity, temperature, complete, level, defect };
}

// 측정 순서대로 다시 판정해 알람의 발생, 등급 변경, 해제를 만듭니다.
function alarmHistory(batches) {
  const events = [];
  for (const batch of batches) {
    const base = { equipment_id: batch.equipment_id, method: batch.method, batch_id: batch.batch_id };
    for (const p of batch.points) {
      if (p.level) events.push({ ...base, item: "temperature", at: p.at, value: p.temp, level: p.level });
    }
    for (const p of batch.positions) {
      if (p.at) events.push({ ...base, item: "thickness", position: p.position, at: p.at, value: p.value, level: p.level });
    }
    if (batch.complete) {
      const at = batch.positions.map((p) => p.at).sort().at(-1);
      events.push({ ...base, item: "nonuniformity", at, value: batch.nonuniformity.value, level: batch.nonuniformity.level });
    }
  }
  events.sort((a, b) => new Date(a.at) - new Date(b.at));

  const open = new Map();
  const alarms = [];
  for (const event of events) {
    if (event.level === "unknown") continue; // 결측은 기존 알람을 해제하지 않습니다.
    const key = [event.equipment_id, event.method, event.item, event.position ?? ""].join("|");
    const alarm = open.get(key);
    if (event.level === "normal") {
      if (alarm) {
        alarm.cleared_at = event.at;
        open.delete(key);
      }
    } else if (!alarm) {
      const created = { ...event, raised_at: event.at, cleared_at: null, changes: [] };
      delete created.at;
      open.set(key, created);
      alarms.push(created);
    } else if (alarm.level !== event.level) {
      alarm.changes.push({ at: event.at, level: event.level });
      alarm.level = event.level;
    }
  }
  return alarms.reverse();
}

// 관리자 저장 요청(#13)을 검사합니다. 잘못된 값이면 null입니다.
function parseCriteria(body) {
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  const { equipment_id, method, item } = body ?? {};
  if (!text(equipment_id) || !METHODS.includes(method) || !ITEMS.includes(item)) return null;
  const changed_by = text(body.changed_by);
  const reason = text(body.reason);
  if (!changed_by || !reason || changed_by.length > 50 || reason.length > 200) return null;
  if (!isNumber(body.normal_limit) || !isNumber(body.warning_limit)) return null;
  const normal_limit = Number(body.normal_limit);
  const warning_limit = Number(body.warning_limit);
  if (!(normal_limit >= 0 && normal_limit < warning_limit)) return null;
  let target = null;
  if (item !== "nonuniformity") {
    if (!isNumber(body.target) || Number(body.target) <= 0) return null;
    target = Number(body.target);
  }
  return { equipment_id: text(equipment_id), method, item, target, normal_limit, warning_limit,
    unit: UNITS[item], changed_by, reason };
}

async function readOxidation(db) {
  const [equipment, criteria, batches] = await Promise.all([
    db.query("SELECT equipment_id, name, description FROM bandoche.oxidation_equipment ORDER BY equipment_id"),
    db.query(`SELECT equipment_id, method, item, target, normal_limit, warning_limit, unit, version,
      changed_by, reason, effective_from FROM bandoche.oxidation_criteria ORDER BY version DESC`),
    db.query(`SELECT batch_id, equipment_id, method, started_at, ended_at FROM bandoche.oxidation_batches
      WHERE started_at > now() - interval '2 hours' ORDER BY started_at DESC`),
  ]);
  const ids = batches.rows.map((b) => b.batch_id);
  const [signals, inspections] = await Promise.all([
    db.query(`SELECT batch_id, measured_at, stage, elapsed_s, furnace_temp_c, gas_flow_slm, recovered
      FROM bandoche.oxidation_signals WHERE batch_id = ANY($1)`, [ids]),
    db.query(`SELECT batch_id, position, wafer_id, lot_id, oxide_thickness_nm, measured_at
      FROM bandoche.oxidation_inspections WHERE batch_id = ANY($1)`, [ids]),
  ]);
  const group = (rows) => rows.reduce((map, row) => map.set(row.batch_id, [...(map.get(row.batch_id) ?? []), row]), new Map());
  const signalMap = group(signals.rows);
  const inspectionMap = group(inspections.rows);
  const judged = batches.rows.map((b) =>
    judgeBatch(b, signalMap.get(b.batch_id) ?? [], inspectionMap.get(b.batch_id) ?? [], criteria.rows));
  return { equipment: equipment.rows, criteria: criteria.rows, batches: judged, alarms: alarmHistory(judged) };
}

// 항상 새 버전을 추가합니다. 이후에 시작하는 배치부터 적용됩니다.
async function saveCriteria(db, c) {
  const { rows } = await db.query(`
    INSERT INTO bandoche.oxidation_criteria
      (equipment_id, method, item, target, normal_limit, warning_limit, unit, changed_by, reason, version)
    SELECT $1::text, $2::text, $3::text, $4::numeric, $5::numeric, $6::numeric, $7::text, $8::text, $9::text,
      coalesce(max(version), 0) + 1
    FROM bandoche.oxidation_criteria WHERE equipment_id = $1::text AND method = $2::text AND item = $3::text
    RETURNING version`,
    [c.equipment_id, c.method, c.item, c.target, c.normal_limit, c.warning_limit, c.unit, c.changed_by, c.reason]);
  return rows[0].version;
}

module.exports = { grade, pickRule, judgeBatch, alarmHistory, parseCriteria, readOxidation, saveCriteria };
