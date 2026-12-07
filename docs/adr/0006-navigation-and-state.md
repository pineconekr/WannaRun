# 0006. 화면 이동과 상태

- 상태: 채택 (2026-12-07)

## 맥락

앱은 한 페이지 안에서 탭으로 화면을 바꾸고, 러닝은 다른 탭으로 옮겨도 계속 측정해야 합니다.

## 결정

- FastAPI에서 /api 라우트를 먼저 등록하고, 그 외 모든 경로는 빌드된 프론트엔드(SPA)를 제공한다. 순서가 바뀌면 SPA 폴백이 API를 가린다. (`backend/main.py`)
- 게스트가 앱 안에서 로그인할 때는 화면 트리를 다시 만들지 않는다. 그래야 진행 중이거나 저장 전인 러닝 결과가 보존된다. (`frontend/src/App.tsx`)
- 로그인 상태가 바뀌면 로그인 시 계정 영토를, 로그아웃 시 게스트 영토를 보여준다. 영토 불러오기가 실패해도 앱은 계속 동작해야 한다. (`frontend/src/components/AuthProvider.tsx`)
- 하단 메뉴는 손가락이 닿는 순간(pointerdown, 누르기 완료 전)에 이동할 화면의 데이터를 미리 받아 전환을 빠르게 한다. (`frontend/src/components/BottomNavigation.tsx`)
- 메뉴에 없는 하위 화면에 있을 때는 그 화면을 담은 상위 메뉴를 현재 위치로 표시한다. (`frontend/src/components/BottomNavigation.tsx`)
- 첫 화면(홈·러닝)에 필요 없는 화면은 코드 분할로 따로 받아 첫 로딩을 줄이고, 메뉴를 누르기 시작할 때(onIntent) 미리 받아 둔다. (`frontend/src/screens/HomeScreen.tsx`)
- 러닝 화면은 한 번 연 뒤에는 다른 탭으로 옮겨도 언마운트하지 않고 유지해 러닝 측정이 끊기지 않게 한다. (`frontend/src/screens/HomeScreen.tsx`)
- 탭 이동을 브라우저 history에 남겨 뒤로가기(브라우저·Android 뒤로 버튼)가 앞 탭으로 돌아가게 한다. 기록이 첫 화면까지 바닥나면 브라우저는 페이지를, Android 앱은 앱을 닫는다. (`frontend/src/screens/HomeScreen.tsx`)
- 기록 목록은 마지막으로 받은 값을 캐시해 두고, 화면을 다시 열 때 비우지 않고 먼저 보여준 뒤 새로 받아 갱신한다. (`frontend/src/services/api.ts`)
- 기록이 바뀌면(저장·삭제 등) 그 전에 보낸 목록 요청의 응답은 버린다. 이 무효화 리스너는 화면들의 새로고침 리스너보다 먼저 등록되어야 한다. (`frontend/src/services/api.ts`)
- 셸은 세로 플렉스로 쌓아 하단 메뉴가 고정 높이를 가정하지 않고 실제 높이만큼 자리를 차지하게 한다. (`frontend/src/styles/shell.css`)
- 하단 메뉴는 먹색 막대이며 현재 탭은 아이콘 뒤 주황 알약으로 표시한다. (`frontend/src/styles/shell.css`)
- 가운데 달리기 버튼은 막대 위로 솟은 주황 원으로 늘 주 행동 색을 유지하고, 현재 화면이면 밝은 고리로 표시한다. (`frontend/src/styles/shell.css`)
- 달리기 탭 표시 점은 달리는 중이면 채운 점이 맥박치고, 저장하지 않은 결과가 있으면 속 빈 고리로 멈춰 있다. (`frontend/src/styles/shell.css`)
- 태블릿·데스크톱과 키가 낮은 가로 휴대폰에서는 하단 막대를 왼쪽 세로 레일로 옮겨 세로 공간을 본문에 돌려주고 셸을 넓혀 화면 폭을 쓴다. (`frontend/src/styles/shell.css`)
