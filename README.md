# 반도체 공정 대시보드

라인 4개의 수율, 온도, 알람을 보여 주는 대시보드 시안입니다.

> 화면의 수치, 알람, 설비 이름은 모두 **예시 데이터**입니다. 실제 설비와 연결되어 있지 않습니다.

## 기능

- KPI 카드 3개: 평균 수율, 온도 이탈 라인 수, 발생 중인 알람 수
- 라인별 현황 표: 상태, 수율과 목표선, 온도 편차, 알람
- 라인별 상세 화면과 설비 화면
- 실시간 시계

## 기술 스택

- Next.js 16 (App Router)
- TypeScript
- Tailwind CSS 4
- React Context (전역 저장소)

## 실행 방법

[Node.js](https://nodejs.org/) 20.9 이상이 필요합니다.

```bash
npm install
npm run dev
```

브라우저에서 http://localhost:3000/dashboard 를 엽니다.

## 화면 주소

| 주소 | 화면 |
|---|---|
| `/` | `/dashboard`로 바로 이동 |
| `/dashboard` | 전체 현황 |
| `/dashboard/lines/1` ~ `/dashboard/lines/4` | 라인별 상세 |
| `/dashboard/equipment` | 설비 |

## 폴더 구조

```text
app/          화면과 주소
components/   화면 조각
lib/          예시 데이터와 상태 판단 규칙
store/        전역 저장소
```

## 상태 기준

- **위험**: 온도가 허용 범위를 벗어났거나 위험 알람이 있음
- **주의**: 알람이 있거나 수율이 목표(92%)보다 낮음
- **정상**: 그 외

## Supabase 연결

1. Supabase 프로젝트의 SQL Editor에서 `supabase/schema.sql`을 실행합니다.
2. `.env.example`을 `.env.local`로 복사하고 Project URL과 Publishable key를 넣습니다.
3. 개발 서버를 다시 시작합니다.

접속 정보가 없으면 `lib/lines.ts`의 예시 데이터를 보여 줍니다. DB 값을 바꾼 뒤에는 화면을 새로고침합니다.

루트의 `index.html`, `style.css`, `script.js`는 처음 만든 HTML 시안이며 Next.js 앱에서는 쓰지 않습니다.
