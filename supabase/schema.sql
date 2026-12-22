-- 반도체 공정 대시보드: 테이블과 예시 데이터 (lib/lines.ts 값과 같습니다)

create table if not exists public.lines (
  id         text primary key,
  name       text not null,
  process    text not null,
  equipment  text not null,
  yield_rate numeric(5, 1) not null check (yield_rate between 0 and 100),
  temp       numeric(6, 1) not null,
  setpoint   numeric(6, 1) not null,
  tolerance  numeric(6, 1) not null check (tolerance >= 0)
);

create table if not exists public.alarms (
  id      bigint generated always as identity primary key,
  line_id text not null references public.lines (id) on delete cascade,
  level   text not null check (level in ('warning', 'critical')),
  message text not null,
  unique (line_id, message)
);

-- 읽기만 공개합니다. 쓰기 정책이 없으므로 공개 키로는 수정할 수 없습니다.
alter table public.lines enable row level security;
alter table public.alarms enable row level security;

grant select on public.lines, public.alarms to anon, authenticated;

drop policy if exists "read lines" on public.lines;
create policy "read lines" on public.lines for select to anon, authenticated using (true);

drop policy if exists "read alarms" on public.alarms;
create policy "read alarms" on public.alarms for select to anon, authenticated using (true);

insert into public.lines (id, name, process, equipment, yield_rate, temp, setpoint, tolerance) values
  ('1', '라인 1', '포토', '노광기',    96.2, 110.4, 110, 1),
  ('2', '라인 2', '식각', '식각 장비', 93.5,  61.2,  60, 2),
  ('3', '라인 3', '증착', '증착 장비', 88.7, 407.8, 400, 5),
  ('4', '라인 4', '확산', '확산로',    95.1, 900.9, 900, 3)
on conflict (id) do nothing;

insert into public.alarms (line_id, level, message) values
  ('2', 'warning',  '챔버 압력 변동'),
  ('3', 'critical', '챔버 온도 상한 초과'),
  ('3', 'critical', '막 두께 규격 이탈'),
  ('3', 'warning',  '가스 유량 편차')
on conflict (line_id, message) do nothing;
