# 0010. 빼앗긴 땅 다시보기

- 상태: 채택 (2026-12-07)

## 맥락

접속했을 때 내가 없는 동안 빼앗긴 칸을 보여주면 다시 달릴 이유가 생깁니다. 다만 누가 빼앗았는지는 밝히지 않습니다.

## 결정

- users.territory_seen_at은 '내가 없는 동안 빼앗긴 땅'을 마지막으로 확인한 시각이며, 그 뒤에 빼앗긴 칸만 다시 보여준다. (`backend/models.py`)
- 빼앗긴 칸은 한 번도 확인하지 않았으면 최근 7일만 보여주고, 최대 400칸(RAIDS_LIMIT)까지만 돌려준다. (`backend/territory.py`)
- 빼앗긴 칸 목록은 내가 지나간 칸 중 마지막 확인 뒤(처음이면 최근 7일) 다른 러너가 더 늦게 지나가 빼앗은 칸이며, 빼앗은 러닝 시작 시각 순으로 RAIDS_LIMIT개까지 담고 빼앗은 러너는 밝히지 않는다. (`backend/territory.py`)
- 접속했을 때 내가 없는 동안 빼앗긴 칸을 다시보기로 보여준다. (`frontend/src/components/RaidReplay.tsx`)
- 습격 다시보기에서는 내 땅(초록)이 빼앗긴 순서대로 흔들리고 금이 간 뒤 남의 땅(보라)으로 바뀌며, 내 칸 수가 함께 줄어든다. (`frontend/src/components/RaidReplay.tsx`)
- 습격 다시보기 전체 길이는 2.6초이고, 칸마다 0.7초짜리 장면이 이 시간 안에서 빼앗긴 순서대로 이어진다. (`frontend/src/components/RaidReplay.tsx`)
- 한 번 받은 습격 보고서와 '확인했어요' 상태는 이번 접속 동안 기억해, 홈을 다시 열어도 같은 다시보기를 또 보여주지 않는다. (`frontend/src/components/RaidReplay.tsx`)
- 빼앗긴 칸이 여러 동네에 흩어져 있으면 가장 많이 빼앗긴 동네에 지도를 맞춘다. 전체 범위(예: 부산 전체)로 줄이면 칸이 보이지 않기 때문이다. (`frontend/src/components/RaidReplay.tsx`)
- 다시보기 중 표시하는 내 칸 수는 진행도(0→1)로 계산해, 영토를 늦게 받아도 최종값이 현재 칸 수와 일치하게 한다. (`frontend/src/components/RaidReplay.tsx`)
- 되찾을 칸이 있고 아직 현재 위치를 모르면, 그 칸이 가장 많이 모인 동네가 보이도록 지도를 맞춘다. (`frontend/src/components/map/RunMap.tsx`)
- 내가 없는 동안 다른 러너에게 빼앗긴 칸은 접속 시 한 번 받아 홈에서 다시보기로 보여준다. (`frontend/src/services/raids.ts`)
- "되찾으러 가기"를 누르면 러닝 지도에 해당 칸을 표시한다. 사용자가 본(seen) 뒤에는 서버가 그 이후의 침공만 준다. (`frontend/src/services/raids.ts`)
