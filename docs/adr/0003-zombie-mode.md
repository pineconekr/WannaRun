# 0003. 좀비 모드

- 상태: 채택 (2026-12-07)

## 맥락

좀비 모드는 달리면서 화면을 보지 않게 하려는 기능이라, 재미보다 안전이 먼저입니다.

## 결정

- 좀비 모드 설정의 규칙 설명은 앱의 코스 기호(▷ 출발 · ○ 통과 · ◎ 도착)로 세 줄로 보여준다. (`frontend/src/components/ZombieSettings.tsx`)
- 좀비 단계는 이름보다 실제로 쫓아오는 페이스를 크게 보여 고르게 하고, 선택은 기기에 저장해 다음 러닝에도 그대로 쓴다. (`frontend/src/components/ZombieSettings.tsx`)
- 워치 알림 옵션은 Android 앱에서만 고를 수 있다. (`frontend/src/components/ZombieSettings.tsx`)
- 일정 시간 GPS 위치가 오지 않으면 좀비도 멈춘다(신호가 끊긴 사이 억울하게 잡히지 않게). (`frontend/src/screens/MapScreen.tsx`)
- GPS 러닝의 좀비 속도는 내 평소 속도 × 단계 배율이며 평소 속도를 넘지 않는다. 데모만 예외로 재생 속도보다 조금 빠르다. (`frontend/src/screens/MapScreen.tsx`)
- 워치 알림은 실제 GPS 러닝에서만 보낸다. 진동은 햅틱 모듈이 데모·모의 위치를 걸러 준다. (`frontend/src/screens/MapScreen.tsx`)
- 좀비 속도는 좀비가 출발할 때의 평소 페이스로 고정한다. 평소 페이스가 늦게 불러와져도 중간에 바꾸지 않는다. (`frontend/src/screens/MapScreen.tsx`)
- 좀비 속도의 기준인 평소 페이스는 이 기기와 계정에 남은 최근 GPS 러닝으로 계산한다. (`frontend/src/screens/MapScreen.tsx`)
- 위치가 오지 않아도(신호 대기·끊김·일시정지) 좀비 상태와 진동 박자는 1초 타이머로 계속 갱신한다. (`frontend/src/screens/MapScreen.tsx`)
- 좀비 모드 결과는 영토·순위와 무관한 놀이 기록이므로 초록·주황 강조색 없이 먹색으로만 표시한다. (`frontend/src/screens/RunScreen.tsx`)
- zombie.ts에는 화면·소리·진동과 무관한 순수 계산만 둔다(테스트가 node에서 그대로 불러온다). (`frontend/src/services/zombie.ts`)
- 안전이 우선이라 멈추거나 신호가 끊기면 좀비도 멈추고, 잡혀도 영토·순위에는 아무 영향이 없다. (`frontend/src/services/zombie.ts`)
- 좀비 속도는 평소 속도에 곱하는 배수로 정하며, 1을 넘지 않아 평소보다 빨리 달리도록 몰아붙이지 않는다. (`frontend/src/services/zombie.ts`)
- 한 번에 흐르는 시간에는 상한을 두되, 데모 재생 시계는 한 번에 몇 초씩 건너뛰므로 데모에서는 상한을 풀어 준다. (`frontend/src/services/zombie.ts`)
- 안전 정지 사유는 일시정지 > 신호 대기 > 멈춤 우선순위로 하나만 적용한다. (`frontend/src/services/zombie.ts`)
- 거리 안내는 GPS 흔들림으로 같은 거리를 여러 번 읽지 않도록, 충분히(RE_ARM_M) 멀어져야 다시 읽는다. (`frontend/src/services/zombie.ts`)
- 러닝이 끝날 때 쫓기던 중이었다면 그 접근도 잡히지 않고 지나간 것으로 센다. (`frontend/src/services/zombie.ts`)
- 잡힘·따돌림 안내는 항상 알리고, 나머지 안내는 최소 간격을 지킨다. (`frontend/src/services/zombie.ts`)
- 무엇을 언제 알릴지는 zombie.ts가 정하고 zombieBeacon은 기기(진동·음성·워치 알림)로 내보내기만 한다. (`frontend/src/services/zombieBeacon.ts`)
- 진동은 데모·모의 위치에서는 MapScreen이 걸러 울리지 않게 하고, 워치 알림은 실제 GPS 러닝일 때만 켠다. (`frontend/src/services/zombieBeacon.ts`)
- 한 번에 여러 사건이 겹치면 가장 새로운 것 하나만 음성으로 읽는다. (`frontend/src/services/zombieBeacon.ts`)
- 좀비 런 결과는 영토·순위와 무관한 놀이 기록이므로 초록·주황 없이 흰 면 + 먹색 숫자로 표시한다. (`frontend/src/styles/result.css`)
- 좀비 속도 선택은 이름보다 쫓아오는 페이스를 크게 보여주는 세 칸이며, 고른 칸은 먹색으로 표시한다. (`frontend/src/styles/run.css`)
- 좀비 모드 거리 표시는 내 뒤 200m를 ◆ ─── ○(나) 막대로 보여주며, 가까울수록 막대가 짧아지고 40m 이내면 경고색으로 바뀐다. (`frontend/src/styles/run.css`)
