-- 공정 2(산화): 테이블, 시연용 기준값, 30초 목업 생성 (#10, #11, #13)
-- 먼저 README 1단계(bandoche 스키마와 bandoche_app 계정)와 20261222153000_fabscope_cron.sql을 실행해야 합니다.
-- 수치는 docs/process-criteria.md의 가상 시연용 값입니다. 실제 설비 설정에 사용하지 않습니다.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE TABLE IF NOT EXISTS bandoche.oxidation_equipment (
  equipment_id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL
);

CREATE TABLE IF NOT EXISTS bandoche.oxidation_criteria (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  equipment_id text NOT NULL REFERENCES bandoche.oxidation_equipment,
  method text NOT NULL CHECK (method IN ('dry', 'wet')),
  item text NOT NULL CHECK (item IN ('thickness', 'temperature', 'nonuniformity')),
  target numeric CHECK (target > 0),
  normal_limit numeric NOT NULL CHECK (normal_limit >= 0),
  warning_limit numeric NOT NULL,
  unit text NOT NULL,
  version integer NOT NULL,
  changed_by text NOT NULL,
  reason text NOT NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  UNIQUE (equipment_id, method, item, version),
  CHECK (normal_limit < warning_limit),
  CHECK ((item = 'nonuniformity') = (target IS NULL))
);

CREATE TABLE IF NOT EXISTS bandoche.oxidation_batches (
  batch_id text PRIMARY KEY,
  equipment_id text NOT NULL REFERENCES bandoche.oxidation_equipment,
  method text NOT NULL CHECK (method IN ('dry', 'wet')),
  started_at timestamptz NOT NULL,
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS oxidation_batches_started ON bandoche.oxidation_batches (started_at);

CREATE TABLE IF NOT EXISTS bandoche.oxidation_signals (
  batch_id text NOT NULL REFERENCES bandoche.oxidation_batches ON DELETE CASCADE,
  measured_at timestamptz NOT NULL,
  stage text NOT NULL CHECK (stage IN ('heating', 'oxidizing', 'cooling', 'inspection')),
  elapsed_s integer NOT NULL,
  furnace_temp_c numeric(6, 1) NOT NULL,
  gas_flow_slm numeric(5, 2) NOT NULL,
  recovered boolean NOT NULL DEFAULT false,
  PRIMARY KEY (batch_id, measured_at)
);

CREATE TABLE IF NOT EXISTS bandoche.oxidation_inspections (
  batch_id text NOT NULL REFERENCES bandoche.oxidation_batches ON DELETE CASCADE,
  position text NOT NULL CHECK (position IN ('inlet', 'middle', 'outlet')),
  wafer_id text NOT NULL,
  lot_id text NOT NULL,
  oxide_thickness_nm numeric(7, 2) NOT NULL CHECK (oxide_thickness_nm > 0),
  measured_at timestamptz NOT NULL,
  PRIMARY KEY (batch_id, position)
);

CREATE TABLE IF NOT EXISTS bandoche.oxidation_clock (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  next_at timestamptz NOT NULL
);

INSERT INTO bandoche.oxidation_equipment VALUES
  ('FUR-01', '확산로 1', '수평형 확산로. 보트의 입구·중앙·출구 웨이퍼를 한 장씩 검사합니다.'),
  ('FUR-02', '확산로 2', '수평형 확산로. 건식과 습식 배치를 번갈아 처리합니다.')
ON CONFLICT DO NOTHING;

INSERT INTO bandoche.oxidation_criteria
  (equipment_id, method, item, target, normal_limit, warning_limit, unit, version, changed_by, reason, effective_from)
SELECT e.equipment_id, c.method, c.item, c.target, c.normal_limit, c.warning_limit, c.unit,
       1, '초기 설정', '팀 시연 판정표', timestamptz '2026-01-01'
FROM bandoche.oxidation_equipment e
CROSS JOIN (VALUES
  ('dry', 'thickness', 100::numeric, 3::numeric, 5::numeric, '%'),
  ('wet', 'thickness', 500, 3, 5, '%'),
  ('dry', 'temperature', 1000, 5, 10, '°C'),
  ('wet', 'temperature', 1000, 5, 10, '°C'),
  ('dry', 'nonuniformity', NULL, 2, 4, '%'),
  ('wet', 'nonuniformity', NULL, 2, 4, '%')
) AS c(method, item, target, normal_limit, warning_limit, unit)
ON CONFLICT DO NOTHING;

-- 키가 같으면 항상 같은 -1 ~ 1 값: 복구로 다시 만들어도 결과가 같습니다.
CREATE OR REPLACE FUNCTION bandoche.oxidation_noise(key text)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT ((('x' || substr(md5(key), 1, 7))::bit(28)::integer) / 134217727.5 - 1)::numeric
$$;

-- 배치 하나는 10분(시연용): 승온 1분, 산화 6분, 냉각 2분 30초, 검사.
-- 배치 번호에 따라 정상, 위치별 편차, 온도 이탈, 얇은 막을 되풀이합니다.
CREATE OR REPLACE FUNCTION bandoche.tick_oxidation()
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  slot timestamptz := date_bin('30 seconds', now(), timestamptz 'epoch');
  first_slot timestamptz;
  ts timestamptz;
  furnace record;
  start_at timestamptz;
  elapsed integer;
  batch_no bigint;
  scenario integer;
  batch text;
  kind text;
  phase text;
  temp numeric;
BEGIN
  SELECT next_at INTO STRICT first_slot FROM bandoche.oxidation_clock WHERE singleton FOR UPDATE;
  IF first_slot > slot THEN RETURN; END IF;
  -- 오래 멈춘 뒤에는 최근 하루만 복구합니다.
  first_slot := greatest(first_slot, slot - interval '1 day');

  FOR ts IN SELECT generate_series(first_slot, slot, interval '30 seconds') LOOP
    start_at := date_bin('10 minutes', ts, timestamptz 'epoch');
    elapsed := extract(epoch FROM ts - start_at)::integer;
    batch_no := (extract(epoch FROM start_at) / 600)::bigint;

    FOR furnace IN SELECT * FROM (VALUES ('FUR-01', 0), ('FUR-02', 1)) AS f(id, idx) LOOP
      batch := furnace.id || '-' || to_char(start_at AT TIME ZONE 'UTC', 'YYYYMMDDHH24MI');
      kind := CASE WHEN (batch_no + furnace.idx) % 2 = 0 THEN 'dry' ELSE 'wet' END;
      scenario := ((batch_no + furnace.idx * 2) % 5)::integer;
      phase := CASE WHEN elapsed < 60 THEN 'heating' WHEN elapsed < 420 THEN 'oxidizing'
                    WHEN elapsed < 570 THEN 'cooling' ELSE 'inspection' END;
      temp := CASE phase
          WHEN 'heating' THEN 600 + elapsed * 6
          WHEN 'oxidizing' THEN 1000 + CASE WHEN scenario = 2 AND elapsed BETWEEN 180 AND 300 THEN 12 ELSE 0 END
          WHEN 'cooling' THEN 1000 - (elapsed - 420) * 2
          ELSE 650 END
        + bandoche.oxidation_noise(batch || elapsed || 't') * 2;

      INSERT INTO bandoche.oxidation_batches (batch_id, equipment_id, method, started_at)
      VALUES (batch, furnace.id, kind, start_at) ON CONFLICT DO NOTHING;

      INSERT INTO bandoche.oxidation_signals
      VALUES (batch, ts, phase, elapsed, temp,
              CASE WHEN phase = 'oxidizing'
                   THEN 5 + bandoche.oxidation_noise(batch || elapsed || 'g') * 0.2 ELSE 0 END,
              ts < slot)
      ON CONFLICT DO NOTHING;

      IF phase = 'inspection' THEN
        INSERT INTO bandoche.oxidation_inspections
        SELECT batch, p.position, batch || '-W' || p.wafer, 'LOT-' || to_char(start_at, 'YYMMDD'),
               (CASE kind WHEN 'dry' THEN 100 ELSE 500 END) * (1
                 + CASE scenario WHEN 1 THEN p.slope * 0.05 WHEN 3 THEN -0.04 ELSE 0 END
                 + bandoche.oxidation_noise(batch || p.position) * 0.008),
               ts
        FROM (VALUES ('inlet', '01', -1), ('middle', '13', 0), ('outlet', '25', 1)) AS p(position, wafer, slope)
        ON CONFLICT DO NOTHING;
        UPDATE bandoche.oxidation_batches SET ended_at = ts WHERE batch_id = batch AND ended_at IS NULL;
      END IF;
    END LOOP;
  END LOOP;

  UPDATE bandoche.oxidation_clock SET next_at = slot + interval '30 seconds' WHERE singleton;
END;
$$;

CREATE OR REPLACE FUNCTION bandoche.prune_oxidation()
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  DELETE FROM bandoche.oxidation_batches WHERE started_at <= now() - interval '90 days';
  DELETE FROM cron.job_run_details
  WHERE end_time <= now() - interval '7 days'
    AND jobid IN (SELECT jobid FROM cron.job
      WHERE jobname IN ('fabscope-oxidation', 'fabscope-oxidation-cleanup') AND username = current_user);
END;
$$;

REVOKE EXECUTE ON FUNCTION bandoche.tick_oxidation(), bandoche.prune_oxidation(),
  bandoche.oxidation_noise(text) FROM PUBLIC, anon, authenticated;

-- 앱 계정은 읽기와 기준값 새 버전 추가만 할 수 있습니다. 기존 버전은 고치거나 지울 수 없습니다.
DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['oxidation_equipment', 'oxidation_criteria', 'oxidation_batches',
                              'oxidation_signals', 'oxidation_inspections', 'oxidation_clock'] LOOP
    EXECUTE format('ALTER TABLE bandoche.%I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('REVOKE ALL ON bandoche.%I FROM PUBLIC, anon, authenticated', name);
    IF name <> 'oxidation_clock' THEN
      EXECUTE format('GRANT SELECT ON bandoche.%I TO bandoche_app', name);
      EXECUTE format('DROP POLICY IF EXISTS %I ON bandoche.%I', name || '_read', name);
      EXECUTE format('CREATE POLICY %I ON bandoche.%I FOR SELECT TO bandoche_app USING (true)', name || '_read', name);
    END IF;
  END LOOP;
END $$;
GRANT INSERT ON bandoche.oxidation_criteria TO bandoche_app;
DROP POLICY IF EXISTS oxidation_criteria_add ON bandoche.oxidation_criteria;
CREATE POLICY oxidation_criteria_add ON bandoche.oxidation_criteria FOR INSERT TO bandoche_app WITH CHECK (true);

-- 처음 실행할 때 바로 이력이 보이도록 2시간 전부터 만듭니다.
INSERT INTO bandoche.oxidation_clock (next_at)
VALUES (date_bin('10 minutes', now() - interval '2 hours', timestamptz 'epoch'))
ON CONFLICT DO NOTHING;
SELECT bandoche.tick_oxidation();
SELECT cron.schedule('fabscope-oxidation', '30 seconds', 'SELECT bandoche.tick_oxidation()');
SELECT cron.schedule('fabscope-oxidation-cleanup', '10 18 * * *', 'SELECT bandoche.prune_oxidation()');
COMMIT;
