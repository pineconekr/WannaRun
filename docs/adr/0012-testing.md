# 0012. 테스트와 빌드

- 상태: 채택 (2026-12-07)

## 맥락

프론트와 서버가 같은 규칙을 따로 구현하는 곳이 있어, 둘이 어긋나지 않게 테스트로 묶습니다.

## 결정

- 서버 현재 시각(run_clock)은 테스트에서 바꿔 끼울 수 있도록 FastAPI 의존성으로 주입한다. (`backend/runs.py`)
- 현황판 집계는 프로세스 메모리에 캐시되므로 테스트마다 새 DB에 맞게 캐시를 비운다. (`backend/tests/conftest.py`)
- 기간 경계 테스트는 미래 날짜 기록도 올리므로 기록 저장 쪽 시계(run_clock)는 그보다 뒤로 고정한다. (`backend/tests/test_leaderboard.py`)
- territory.ts는 호출될 때만 window를 건드리므로, 테스트의 window shim은 import 뒤에 설치해도 된다. (`frontend/tests/territory.test.ts`)
- 칸 선택 기준값 fixture는 backend/territory.py의 cells_along이 만든 것이며 backend/tests/test_territory.py도 같은 파일을 검사한다. (`frontend/tests/territory.test.ts`)
- 서버나 프론트의 칸 선택 규칙을 바꾸면 양쪽을 함께 고치고 공유 fixture를 다시 생성해야 한다. (`frontend/tests/territory.test.ts`)
- Android 빌드 산출물은 Gradle이 잠그고 있어 감시하면 개발 서버가 EBUSY로 죽으므로, 개발 서버 감시 대상에서 android 디렉터리를 제외한다. (`frontend/vite.config.ts`)
