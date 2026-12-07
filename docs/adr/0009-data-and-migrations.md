# 0009. 데이터, 마이그레이션, 시연 데이터

- 상태: 채택 (2026-12-07)

## 맥락

Alembic 없이 추가형 마이그레이션 스크립트를 쓰고, 시연 데이터는 실서비스와 분리된 Neon demo 브랜치에 넣습니다.

## 결정

- 영토 백필(backend.backfill_territory)은 모든 사용자의 영토와 칸 주인을 러닝 기록에서 H3 해상도 10으로 다시 만든다. --yes 없이는 대상 DB만 출력하고, 기존 영토를 지우고 다시 계산하므로 여러 번 실행해도 결과가 같다(멱등). 칸은 그 칸을 지나간 가장 최근 러닝의 주인이 갖고, 영토를 지운 사용자는 지운 뒤 시작한 러닝만 센다. (`backend/backfill_territory.py`)
- PostgreSQL(Neon) 스키마 업그레이드(backend.migrate)는 계정·러닝을 보존하는 추가형(additive)이며 재실행해도 안전하다(테이블·레코드를 지우거나 재생성하지 않음, 실행 전 백업 권장). 기존 기록은 데모/GPS 출처를 알 수 없어 legacy로 분류하고, SQL 기본값은 legacy로 두되 API/ORM 생성은 명시적으로 gps가 기본이다. 랭킹·개인 통계는 거리와 시간이 양수인 GPS 러닝만 센다. territory_owners(칸당 현재 주인 1명)를 처음 만들 때 같은 트랜잭션에서 territory_cells로 채우고 territory_cells 자체는 건드리지 않는다. runs.area_cells(약 2km 활동 지역 칸)는 없으면 경로로 채운다. users.territory_seen_at은 백필 없이 비어 있게 시작한다. (`backend/migrate.py`)
- 마이그레이션은 사용자/세션 행을 건드리지 않는 방식(advisory lock 등)으로 동시 실행을 직렬화한다. (`backend/migrate.py`)
- 추가 컬럼 제약은 컬럼 수준 CHECK로 둔다. PostgreSQL과 SQLite 모두 ALTER TABLE ADD COLUMN에서 지원하기 때문이다. (`backend/migrate.py`)
- 출처를 지정하지 않은 직접 SQL 삽입은 source=legacy가 되어 랭킹에서 빠지고, API/ORM 생성은 gps가 기본이다. (`backend/models.py`)
- runs.area_cells는 저장 시 한 번 계산해 둔 활동 지역 칸으로, 활동 지역 조회가 경로 전체를 읽지 않게 하는 비정규화 캐시다. (`backend/models.py`)
- 데모 시드(backend.seed_demo)는 DEMO_RUNNERS 아이디의 계정만 만들고 지우며(--remove) 다른 계정은 건드리지 않는다. 재실행하면 데모 러너 기록만 오늘 기준으로 새로 만든다(중복 없음). 기록은 source='gps'라 랭킹·통계·영토에 실제처럼 집계되므로, 실서비스(production 브랜치)가 아닌 Neon demo 브랜치에만 넣는다. (`backend/seed_demo.py`)
- 데모 러너의 가장 최근 기록은 몇 시간 전으로 두어 이번 주·이번 달 랭킹에도 잡히게 한다. (`backend/seed_demo.py`)
- territory 모듈 함수는 Session과 Connection을 모두 받는다. 마이그레이션이 Connection으로 호출하기 때문이다. (`backend/territory.py`)
- SQLite는 시간대를 저장하지 않으므로 읽은 시각은 UTC로 간주한다. (`backend/territory.py`)
- territory_owners를 처음 만들 때 기존 territory_cells로 한 번만 채우며, 이미 지운 영토가 되살아나지 않도록 territory_cells에 남아 있는 (사용자, 칸)만 쓴다. (`backend/territory.py`)
- 인증 토큰은 예전 버전에서 sessionStorage에 저장했으므로, 앱 시작 시 sessionStorage의 토큰을 localStorage로 한 번 옮겨 기존 로그인을 유지한다. (`frontend/src/components/AuthProvider.tsx`)
- 서버 기록과 기기 기록을 짝지을 때는 영속 ID로만 맞춘다. 날짜·거리 같은 근사값으로 추정하지 않으며, 겹치면 서버 메타데이터가 우선한다. (`frontend/src/screens/HistoryScreen.tsx`)
- 서버 러닝을 지울 때 같은 러닝의 기기 사본도 함께 지운다. 그렇지 않으면 사본이 '이 기기 기록'으로 되살아난다. (`frontend/src/screens/HistoryScreen.tsx`)
- 부산 대회 일정 목록은 KorMarathon 부산 2026 일정 페이지를 2026-11-07 기준으로 정리한 정적 데이터다. (`frontend/src/services/busanEvents.ts`)
- 브라우저(기기)에 저장한 기록은 계정별로 분리하며, 절대 서버 기록처럼 보여주지 않는다. (`frontend/src/services/runRecords.ts`)
- 수영강 A 코스 좌표는 출발점부터 반환점까지만 저장하고, 복귀 구간은 같은 길을 역순으로 생성한다. (`frontend/src/services/suyeongACourse.ts`)
