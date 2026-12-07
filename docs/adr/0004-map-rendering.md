# 0004. 지도 표시

- 상태: 채택 (2026-12-07)

## 맥락

모든 화면이 Leaflet 지도와 H3 육각형 칸을 그립니다. 바탕 타일이 영토와 코스 색을 덮지 않고, 칸이 많아도 읽히며 느려지지 않아야 합니다.

## 결정

- 지도 영역 조회는 한 변이 0.25도를 넘으면 거절하고, 칸이 상한보다 많으면 잘라서(truncated) 돌려준다(서버 부하 제한). (`backend/territory.py`)
- 지도 영역 조회는 칸 중심 좌표로 고르므로 가장자리에 걸친 칸도 포함되게 영역을 0.001도(약 110m) 넓혀 찾는다. (`backend/territory.py`)
- 첫 화면이 그려지기 전에 index.html의 인라인 스크립트에서 저장된 테마를 먼저 적용해 밝은 화면이 번쩍이는 현상(FOUC)을 막는다. 앱이 뜬 이후의 테마 관리는 services/theme.ts가 맡는다. (`frontend/index.html`)
- 지도 위 코스 기호(출발 삼각형, 도착 이중 원, 출발=도착이면 원 안 삼각형)는 오리엔티어링 지도처럼 주황 선으로 그리고, 누를 수 없는 표시라 지도 클릭을 가로채지 않게 한다. (`frontend/src/components/map/CourseMarker.tsx`)
- 출발·도착 지점이 같은 코스로 보는 거리(LOOP_METERS)는 서버와 같은 규칙 파일에서 가져온다. (`frontend/src/components/map/CourseMarker.tsx`)
- 바탕 타일은 API 키 없이 쓸 수 있는 OSM 인도주의(HOT) 스타일을 쓰고, CSS로 채도를 낮춰 초록 영토와 주황 경로가 앞에 보이게 한다. CARTO Voyager는 2026년 기준 API 키가 필요해 쓰지 않는다. (`frontend/src/components/map/MapTiles.tsx`)
- CARTO Voyager 타일은 2026년 기준 API 키가 필요하므로 사용하지 않는다. (`frontend/src/components/map/MapTiles.tsx`)
- 줌 15보다 멀리 보면 영토 칸(변 약 76m)이 몇 픽셀뿐이라 테두리가 그물처럼 보이므로, 지도에 is-far 클래스를 붙여 칸 테두리와 경유지 점을 숨긴다. (`frontend/src/components/map/MapTiles.tsx`)
- 지도를 움직이는 동안에는 요청하지 않고, 움직임이 멈추면 다른 러너 칸을 한 번만 받는다. (`frontend/src/components/map/RivalLoader.tsx`)
- 다른 러너 칸은 화면 가장자리 바깥까지 조금 넓혀 받아, 살짝 움직일 때 빈 곳이 보이지 않게 한다. (`frontend/src/components/map/RivalLoader.tsx`)
- 러닝 화면 지도는 1초마다 바뀌는 시계와 분리해, 위치·경로·칸이 바뀔 때만 다시 그린다. (`frontend/src/components/map/RunMap.tsx`)
- 러닝 지도는 위치가 화면 가운데 영역을 벗어날 때만 따라간다. 위치가 화면 밖이면 즉시 옮기고, GPS 추적 중에는 부드럽게 이동한다. (`frontend/src/components/map/RunMap.tsx`)
- react-leaflet에서 className·interactive는 Leaflet 생성 옵션이므로 pathOptions가 아니라 컴포넌트 prop으로 넘겨야 실제 SVG 요소에 적용된다. (`frontend/src/components/map/RunMap.tsx`)
- 여러 칸을 하나의 멀티폴리곤으로 넘길 때는 각 칸을 고리 하나짜리 다각형 배열로 감싸야 한다. 배열 하나만 감싸면 첫 칸 외에는 구멍으로 그려진다. (`frontend/src/components/map/TerritoryLayer.tsx`)
- 이미 가진 칸은 SVG 경로 하나(멀티폴리곤)로 묶어, 칸이 수천 개여도 DOM 노드는 하나로 유지한다. (`frontend/src/components/map/TerritoryLayer.tsx`)
- 달리는 동안 부모가 1초마다 다시 그려도, 칸 집합이 그대로면 영토 도형을 다시 계산하지 않도록 메모한다. (`frontend/src/components/map/TerritoryLayer.tsx`)
- 경로 그리기 애니메이션이 경로 길이와 무관하게 같은 시간에 끝나도록 SVG 경로 길이(pathLength)를 1로 맞춘다. (`frontend/src/components/map/TerritoryMap.tsx`)
- 지도에 data-ready가 붙기 전에는 영토 등장·경로 그리기 모션을 멈춰 두어, 빈 회색 바탕 위에서 모션이 끝나 버리지 않게 한다. (`frontend/src/components/map/TerritoryMap.tsx`)
- 고정 대기 시간 없이 바탕 타일의 load로 준비를 판단하고, 타일 하나라도 실패하면(tileerror) 기다리지 않고 바로 영토를 드러낸다. (`frontend/src/components/map/TerritoryMap.tsx`)
- 데모 계획 경로(주황 점선)는 데모 패널이 열렸을 때만 지도에 그린다. 닫혀 있을 때 보이면 GPS 러닝이 따라가야 할 코스로 오해된다. (`frontend/src/screens/MapScreen.tsx`)
- 경로 표시는 끝난 구간 배열은 그대로 두고 지금 그리는 구간만 새로 복사해, 새 점이 Polyline에 반영되면서도 전체 복사를 피한다. (`frontend/src/screens/MapScreen.tsx`)
- 영토 전체를 한 화면에 맞추면 동네가 여러 곳일 때 부산 전체로 줌아웃되어 칸이 보이지 않는다. (`frontend/src/services/territory.ts`)
- 그래서 지도는 칸이 가장 많이 모인 동네(H3 해상도 8 부모 칸, 변 약 460m)와 그 이웃만 화면에 맞춘다. (`frontend/src/services/territory.ts`)
- 바탕 지도 타일은 채도를 낮춰 영토(초록·보라)와 코스(주황)가 지도 원래 색보다 앞에 보이게 한다. 필터는 타일 판에만 적용되어 칸·경로·마커에는 영향이 없다. (`frontend/src/styles/base.css`)
- 어두운 테마에서는 타일의 명도를 반전하고 무채색으로 만들어 화면이 밝아지지 않게 하고, 보라빛이 남의 땅 색과 섞이지 않게 한다. (`frontend/src/styles/base.css`)
- 남의 칸은 길 이름을 가리지 않도록 옅게 칠하고, 내 칸(초록)이 항상 앞에 보이게 한다. (`frontend/src/styles/base.css`)
- 확대 15 미만(is-far)에서는 칸이 몇 픽셀뿐이라 테두리를 빼고 면만 칠해 덩어리로 읽히게 하며, 계획 경로의 경유지 점도 숨긴다. (`frontend/src/styles/base.css`)
- 되찾을 칸(내가 없는 동안 빼앗긴 칸)은 보라 점선 테두리로 강조하며, 멀리 봐도 테두리를 유지한다. (`frontend/src/styles/base.css`)
- 경로는 주황 코스선으로 그리고, 아직 달리지 않은 계획 경로는 점선으로 구분한다. (`frontend/src/styles/base.css`)
- 결과 지도는 타일이 그려질 때까지 등장 모션을 멈추고, 경로를 그린 뒤 칸이 따라 드러나게 한다. (`frontend/src/styles/result.css`)
- 경로 지정 중 되돌리기 버튼은 왼쪽 위 확대 버튼과 오른쪽 아래 출처 표시를 피해 왼쪽 아래에 둔다. (`frontend/src/styles/run.css`)
- 상황판 칸의 진하기는 가장 많이 점령된 칸 대비 제곱근 비율을 4단계 클래스(is-d1~d4)로 넘기고, 스타일시트가 --wr-density로 채움을 정한다. 단계가 바뀌면 Leaflet이 className을 갱신하지 않으므로 단계를 key에 넣어 다시 그린다. (`frontend/src/screens/BoardScreen.tsx`)
