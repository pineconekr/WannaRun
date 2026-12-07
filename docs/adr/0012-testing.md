# 0012. 테스트와 빌드

- 상태: 채택 (2026-12-07)

## 맥락

프론트와 서버가 같은 규칙을 따로 구현하는 곳이 있어, 둘이 어긋나지 않게 테스트로 묶습니다.

## 결정

- 서버 현재 시각(run_clock)은 테스트에서 바꿔 끼울 수 있도록 FastAPI 의존성으로 주입한다. (`backend/runs.py`)
- 현황판 집계는 프로세스 메모리에 캐시되므로 테스트마다 새 DB에 맞게 캐시를 비운다. (`backend/tests/conftest.py`)
- 기간 경계 테스트는 미래 날짜 기록도 올리므로 기록 저장 쪽 시계(run_clock)는 그보다 뒤로 고정한다. (`backend/tests/test_leaderboard.py`)
- 서버의 규칙 상수는 backend/rules.json을 직접 읽어 같은지 검사하고, 업로드 점 수 상한은 경계값으로 검사한다. (`backend/tests/test_rules.py`)
- grid_path_cells가 실제로 실패하는 오각형 칸 근처 구간으로 보간 대체 경로를 검사한다. 테스트는 그 구간에서 h3가 여전히 실패하는지도 확인해, 대체 경로가 검사되지 않은 채 남지 않게 한다. (`backend/tests/test_territory.py`)
- 노드 테스트는 확장자 없는 상대 import(./rules, ./storage)를 쓰는 앱 코드를 그대로 불러오도록 tests/resolveTs.mjs 훅이 .ts를 붙여 찾고, auth.ts의 parameter property 때문에 --experimental-transform-types로 실행한다. (`frontend/tests/resolveTs.mjs`)
- territory.ts와 storage.ts는 호출될 때만 localStorage·window를 건드리므로, 테스트의 shim은 import 뒤에 설치해도 된다. (`frontend/tests/territory.test.ts`)
- 칸 선택 기준값 fixture는 backend/territory.py의 cells_along이 만든 것이며 backend/tests/test_territory.py도 같은 파일을 검사한다. 칸 계산은 오프라인 미리보기 때문에 서버·앱 두 벌이므로 이 fixture가 둘을 묶는 안전장치이고, h3 경로 계산이 실패해 보간으로 채우는 오각형 근처 구간(pentagon)도 들어 있다. (`frontend/tests/territory.test.ts`)
- 서버나 프론트의 칸 선택 규칙을 바꾸면 양쪽을 함께 고치고 공유 fixture를 다시 생성해야 한다. (`frontend/tests/territory.test.ts`)
- 영토 동기화 재시도는 fetch를 바꿔 끼우고 online·visibilitychange 이벤트와 가짜 setTimeout 시계(mock.timers)로 검사한다. (`frontend/tests/territory.test.ts`)
- Android 빌드 산출물은 Gradle이 잠그고 있어 감시하면 개발 서버가 EBUSY로 죽으므로, 개발 서버 감시 대상에서 android 디렉터리를 제외한다. (`frontend/vite.config.ts`)
- 앱이 backend/rules.json을 import하므로 개발 서버의 server.fs.allow에 워크스페이스 루트와 그 파일 하나만 더한다. 빌드는 JSON 값을 번들에 넣는다. (`frontend/vite.config.ts`)
