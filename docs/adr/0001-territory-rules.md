# 0001. 영토 규칙

- 상태: 채택 (2026-12-07)

## 맥락

땅따먹기는 앱의 핵심 게임이고, 같은 칸 계산을 서버(`backend/territory.py`)와 프론트(`frontend/src/services/territory.ts`)가 함께 씁니다. 누가 칸을 갖고 언제 빼앗기는지가 공정해야 합니다.

## 결정

- users.territory_cleared_at은 '내 영토 지우기'를 누른 시각이며, 이보다 먼저 시작한 러닝은 다시 영토가 되지 않는다. (`backend/models.py`)
- territory_cells는 사용자가 지나간 H3 칸(해상도 10) 기록(사용자당 칸 하나 한 행)으로, 빼앗겨도 남아 빼앗긴 칸 수 계산에 쓰인다. 현재 주인은 territory_owners가 정한다. (`backend/models.py`)
- 칸마다 현재 주인은 한 명이며, 그 칸을 지나간 가장 최근 러닝(시작 시각 기준, 같으면 러닝 ID가 큰 쪽)의 주인이 갖는다. (`backend/models.py`)
- territory_owners.captured_at은 주인을 정한 러닝의 시작 시각이며, 이보다 늦게 시작한 러닝만 칸을 빼앗을 수 있다. (`backend/models.py`)
- 러닝 기록과 영토 차지는 한 트랜잭션으로 저장해 둘이 어긋나지 않게 한다. (`backend/runs.py`)
- 러닝을 지우면 그 러닝이 차지한 칸은 남은 러닝 기준으로 주인을 다시 정한다(빼앗았던 칸은 이전 주인에게 돌아감). (`backend/runs.py`)
- 땅따먹기: 러닝 경로가 지나간 H3 칸(해상도 10, 변 약 76m)을 차지한다. 칸마다 주인은 한 명이고 그 칸을 지나간 가장 최근 러닝(시작 시각, 같으면 러닝 ID 순)의 주인이 갖는다. 다른 러너가 더 늦게 지나가면 빼앗긴다. (`backend/territory.py`)
- 이웃한 두 GPS 점이 MAX_GAP_METERS보다 멀면 GPS 튐으로 보고 중간 칸을 채우지 않는다(양 끝 칸만). (`backend/territory.py`)
- GPS 러닝만 칸을 차지한다. 데모(지도에 찍은 경로 재생)·legacy·50m 미만·시간 0 이하 러닝과, 영토를 지우기 전에 시작한 러닝은 제외한다. (`backend/territory.py`)
- claim_run은 더 먼저 시작한 러닝이 가진 칸을 빼앗으며, commit은 호출한 쪽이 한다. (`backend/territory.py`)
- 동시에 저장해도 칸마다 원자적(조건부 upsert)으로 비교해, 더 늦게 시작한 러닝(같으면 ID가 큰 러닝)이 이긴다. (`backend/territory.py`)
- 영토 재계산 시 영토를 지운 사용자는 지운 뒤 시작한 러닝만 센다. 따라서 지울 때 빈 칸이 된 칸이라도 그 칸을 더 먼저 지나간 다른 러너가 있으면 그 러너에게 돌아간다. (`backend/territory.py`)
- 러닝 삭제 시 그 러닝이 지나간 칸의 주인과 지나간 칸 기록을 남은 러닝으로 다시 정한다. 빼앗았던 칸은 그 전에 가장 늦게 지나간 러너에게 돌아간다. 러닝 삭제(flush) 뒤 호출하며 commit은 호출한 쪽이 한다. (`backend/territory.py`)
- 러닝 삭제 후 재계산은 해당 칸들을 지나간 적 있는 사용자만 다시 계산하면 된다(지나간 칸 기록은 차지할 때마다 남기 때문). (`backend/territory.py`)
- 내 영토 지우기: 내가 가진 칸은 빈 칸이 되고(이전 주인에게 돌아가지 않음), 지금보다 먼저 시작한 러닝은 다시 영토가 되지 않는다. 러닝 기록은 그대로 둔다. (`backend/territory.py`)
- 다른 러너의 칸은 로그인했을 때만, 지도가 보여주는 영역 안의 것만 받아 온다. 받아 오기와 그리기(TerritoryLayer)는 분리한다. (`frontend/src/components/map/RivalLoader.tsx`)
- 러닝을 저장하면 칸 주인이 바뀌었을 수 있으므로 다른 러너 칸을 다시 받는다. (`frontend/src/components/map/RivalLoader.tsx`)
- 다른 러너의 칸은 주인을 구분하지 않고 한 가지 색으로, 내 칸 아래 층에 그린다. (`frontend/src/components/map/TerritoryLayer.tsx`)
- 내가 방금 지나간 칸(달리는 중 포함)은 내 칸으로 그리므로 다른 러너 칸 목록에서 뺀다. (`frontend/src/components/map/TerritoryLayer.tsx`)
- 러닝을 지우면 그 러닝이 차지했던 칸은 서버가 이전 주인에게 돌려준다. 그래서 삭제 뒤 클라이언트는 내 영토를 서버에서 다시 받아 온다. (`frontend/src/screens/HistoryScreen.tsx`)
- 최소 거리(50m)보다 짧은 러닝은 영토·기록으로 남기지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 계정의 데모 러닝은 영토가 되지 않으므로 홈 HUD의 새 칸 수에 더하지 않는다(결과 화면 문구와 일치). (`frontend/src/screens/MapScreen.tsx`)
- 새 점을 칸으로 바꿀 때는 직전 점부터 이어서 계산해야 두 점 사이를 지난 칸이 빠지지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 계정의 데모 러닝은 서버가 영토로 받지 않으므로 지나간 칸만 미리보기로 보여 준다. (`frontend/src/screens/MapScreen.tsx`)
- 영토 칸은 H3 해상도 10 육각형이며 평균 넓이 약 15,050㎡(위치와 무관하게 거의 일정)를 상수로 써서 넓이를 환산한다. (`frontend/src/services/format.ts`)
- 땅따먹기 영토는 러닝 경로가 지나간 H3 칸(해상도 10, 변 약 76m)이다. (`frontend/src/services/territory.ts`)
- 로그인 상태에서는 서버(GET /users/me/territory)가 영토의 정본이고, 로그인 없이 둘러보는 동안만 브라우저에 저장한다. (`frontend/src/services/territory.ts`)
- 칸마다 주인은 한 명이며 다른 러너가 더 늦게 지나간 칸은 빼앗긴다. 지도에 보이는 다른 러너의 칸(rivals)은 로그인했을 때만 지도 영역별로 받아 온다. (`frontend/src/services/territory.ts`)
- 다른 러너의 칸은 익명으로, 누구의 칸인지 알 수 없게 제공한다(프라이버시). (`frontend/src/services/territory.ts`)
- 러닝 결과의 "빼앗은 칸"은 지도에 보였던 다른 러너의 칸 기준으로 프론트에서 계산하므로 서버 값과 조금 다를 수 있다. 계정의 데모 러닝(preview)은 영토에 더하지 않고 지나간 칸만 계산한다. (`frontend/src/services/territory.ts`)
- 연속한 두 점 사이가 MAX_GAP_METERS보다 멀면 GPS 튐으로 보고 중간 칸을 채우지 않는다. (`frontend/src/services/territory.ts`)
- 계정 모드로 바꿀 때 서버 값이 올 때까지 영토를 비워 두어, 게스트 영토가 계정 화면에 비치지 않게 한다. (`frontend/src/services/territory.ts`)
- 계정 영토는 러닝을 저장할 때 서버가 확정하며 프론트는 화면 표시용으로만 더한다. 서버는 데모 러닝에 칸을 주지 않으므로 preview에서는 영토를 바꾸지 않고 지나간 칸만 돌려준다. (`frontend/src/services/territory.ts`)
- 영토 동기화는 더 늦게 시작한 요청(로그아웃·다른 계정 전환 포함)이 있으면 이전 응답을 버려, 다른 계정의 영토가 섞이지 않게 한다. (`frontend/src/services/territorySync.ts`)
- 영토 초기화는 영토만 지우고 러닝 기록은 그대로 둔다. 서버 삭제가 실패하면 화면의 영토도 그대로 둔다. (`frontend/src/services/territorySync.ts`)
- 다른 러너의 땅은 소유자를 구분하지 않고 보라 한 색으로만 칠한다. (`frontend/src/styles/base.css`)
- 부재 중 빼앗긴 땅 다시보기는 홈 맨 위 판에 두며, 내 땅(초록)이 빼앗긴 순서대로 흔들리고 금이 간 뒤 남의 땅(보라)으로 바뀐다. (`frontend/src/styles/home.css`)
