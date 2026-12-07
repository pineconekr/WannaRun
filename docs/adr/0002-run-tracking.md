# 0002. 러닝 측정

- 상태: 채택 (2026-12-07)

## 맥락

GPS는 흔들리고 끊기며, 웹은 화면이 꺼지면 멈춥니다. 측정값이 랭킹과 영토의 근거라 잘못된 점을 걸러내고 앱이 닫혀도 기록을 잃지 않아야 합니다.

## 결정

- 기록 검증에서 기기 시계가 서버보다 최대 10분(CLOCK_SKEW) 빠른 것은 허용한다. (`backend/runs.py`)
- 일시정지를 뺀 활동 시간은 시작~종료 사이에 들어와야 하며, 초 단위 반올림 여유로 60초(DURATION_SLACK_S)를 둔다. (`backend/runs.py`)
- 앱은 경로 점 사이 거리만 더하므로 거리는 경로 길이를 넘지 않아야 한다. 긴 기록은 경로 점을 솎아 올려 경로가 짧아질 수 있으므로 경로 길이×1.25+100m까지 허용한다. (`backend/runs.py`)
- 평균 속도 상한과 업로드 경로·속도 표본 수 상한은 공유 규칙 파일(backend/rules.json)의 maxSpeedMps·maxUploadPoints를 읽어, 앱이 받아들인 기록을 서버가 다른 기준으로 거절하지 않게 한다. (`backend/runs.py`)
- 달리는 중 경과 시간의 1초 갱신은 별도 시계 컴포넌트 하나에 가둬, 지도·계기판 전체가 매초 다시 그려지지 않게 한다. (`frontend/src/components/LiveClock.tsx`)
- 경과 시간 기준 시각은 주입받는다: 데모는 재생 시계를, 실제 GPS 러닝은 Date.now를 쓴다. (`frontend/src/components/LiveClock.tsx`)
- 화면을 껐다 켜면 interval이 밀려 있으므로 화면이 다시 보일 때 경과 시간을 즉시 다시 계산한다. (`frontend/src/components/LiveClock.tsx`)
- 속도 차트 다운샘플링은 구간마다 실제 최저·최고값과 양 끝값만 남기고 값을 보간해 지어내지 않는다. (`frontend/src/components/SpeedChart.tsx`)
- 일정 속도보다 느리면 페이스가 수십 분/km 같은 무의미한 값이 되므로 화면에 표시하지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 달리는 중 기록을 주기적으로 기기에 저장하며, 그 간격이 앱이 갑자기 닫혔을 때 잃을 수 있는 최대 구간이다. (`frontend/src/screens/MapScreen.tsx`)
- GPS 오차는 5m 단위로 반올림해 표시해, 화면 낭독기가 읽는 문장이 매초 바뀌지 않게 한다. (`frontend/src/screens/MapScreen.tsx`)
- 상태 문구는 같은 상태가 이어지면 다시 읽지 않고, km 통과 같은 알림은 8초 동안 다른 문구로 덮어쓰지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 진행 중 러닝의 기기 저장은 GPS 러닝만 한다. 데모는 다시 재생하면 되므로 저장하지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 데모·모의 위치 러닝에서는 진동(햅틱)하지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 앱이 닫혀 멈춘 러닝이 있으면 다시 열 때 일시정지 상태로 되살린다. (`frontend/src/screens/MapScreen.tsx`)
- 앱이 백그라운드로 가거나 닫히기 직전(visibilitychange/pagehide)에 진행 중 러닝을 한 번 더 저장한다. (`frontend/src/screens/MapScreen.tsx`)
- GPS 위치가 10초 넘게 오지 않으면 사용자에게 알린다. (`frontend/src/screens/MapScreen.tsx`)
- 웹에서는 화면이 꺼지면 위치 수신이 끊기므로 달리는 동안 Wake Lock으로 화면을 켜 둔다. (`frontend/src/screens/MapScreen.tsx`)
- 데모는 재생 시계가 실제보다 빨라 종료 시각이 미래가 되므로, 실제로 끝난 현재 시각으로 당긴다. 서버는 미래 시각의 기록을 받지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 저장 전 러닝 결과는 기기에 남겨, 앱이 닫혀도 다시 열면 그대로 이어서 저장할 수 있게 한다. (`frontend/src/screens/RunScreen.tsx`)
- 새 러닝이 시작되면 이전에 버린 결과는 더 이상 되돌릴 수 없다(되돌리기 안내가 달리는 중 계기판을 가리지 않게). (`frontend/src/screens/RunScreen.tsx`)
- 러닝 종료 시 계기판이 진행 기록을 지우기 전에 결과를 먼저 기기에 저장한다. (`frontend/src/screens/RunScreen.tsx`)
- 직접 찍은 데모 경로는 기기 저장에 실패하면 false를 돌려주고 변경 알림을 보내지 않는다. 알림을 받은 화면이 저장소의 예전 경로로 지금 찍은 경로를 덮어쓰지 않게 하기 위해서다. 왕복 코스 판정 거리는 공유 규칙 값 LOOP_METERS를 쓴다. (`frontend/src/services/customDemoRoute.ts`)
- 달리는 중 휴대폰을 보지 않아도 알 수 있게 주요 순간을 짧은 진동으로 알린다. (`frontend/src/services/haptics.ts`)
- 진동 패턴마다 의미는 하나씩만 두며, 데모 러닝 중이거나 화면이 숨겨진 상태에서는 진동하지 않는다. (`frontend/src/services/haptics.ts`)
- 위치 추적 시작 함수는 즉시 해제 함수를 반환해, 권한 창이 열려 있는 사이 취소해도 추적기가 남지 않게 한다. 측정은 계속하되 알려야 할 상황(예: 알림 권한이 없어 화면이 켜진 동안만 기록)은 onNotice로 알린다. (`frontend/src/services/location.ts`)
- Android에서 알림 권한이 없으면 백그라운드 위치 서비스를 띄울 수 없으므로, 화면이 켜진 동안만 받는 위치 추적으로 대체한다. (`frontend/src/services/location.ts`)
- 시작 전 GPS 준비 상태 미리보기는 이미 위치 권한이 있을 때만 켜서 권한 창을 먼저 띄우지 않는다. Android 앱에서도 알림 권한·백그라운드 서비스 없이 WebView 위치만 쓴다. (`frontend/src/services/location.ts`)
- 연속한 두 위치가 비현실적으로 빠르거나 너무 오래 떨어져 있으면 튄 값·끊김으로 보고 경로 선을 잇지 않는다. (`frontend/src/services/tracking.ts`)
- 데모 경로는 약 stepMeters 간격의 점을 필요할 때마다 생성하며, 긴 경로도 전체 점 배열을 미리 만들지 않는다. (`frontend/src/services/tracking.ts`)
- 앵커에서 움직인 거리가 그 위치의 보고 정확도(accuracy, 약 68% 신뢰 반경) 안이면 GPS 흔들림으로 보고 거리·경로에 넣지 않고 쌓아 둔다. 기준은 최소 3m(MIN_MOVE_FLOOR_M, 정확도가 아주 좋아도 남는 수신기 잡음)·최대 15m(MIN_MOVE_CEILING_M)이다. 최대값은 정확도 50m까지 받는 약한 신호에서 거리가 늦게 반영되거나 러닝 끝에 버려지는 거리를 15m 아래로 묶는다. (`frontend/src/services/tracking.ts`)
- 러닝 시간은 타이머 호출 횟수가 아니라 위치 측정 시각과 실제 경과 시간으로 계산한다. (`frontend/src/services/tracking.ts`)
- GPS 러닝의 시간은 시작 버튼을 누른 때가 아니라 첫 위치가 잡힌 때부터 잰다. (`frontend/src/services/tracking.ts`)
- 앱 종료 대비로 저장하는 러닝 상태에서는 직전 위치를 버려, 복원 뒤 첫 위치가 새 구간으로 시작되게 한다. (`frontend/src/services/tracking.ts`)
- 달리던 중 저장하면 저장 순간 일시정지된 것으로 둔다. 앱이 꺼져 있던 시간은 러닝 시간에 넣지 않는다. (`frontend/src/services/tracking.ts`)
- 달리는 중 계기판은 팔 길이에서 읽히는 먹색 계기판으로, 거리를 가장 크게 표시한다. (`frontend/src/styles/run.css`)
- 일시정지 중에는 숫자를 흐린 색(그래도 4.5:1 이상)으로 바꾸고 시간만 깜빡여 멈춘 상태를 알린다. (`frontend/src/styles/run.css`)
