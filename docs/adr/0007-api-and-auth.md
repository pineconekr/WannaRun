# 0007. API와 인증

- 상태: 채택 (2026-12-07)

## 맥락

같은 화면을 웹과 Android 앱이 함께 쓰고, 서버는 Vercel의 FastAPI와 Neon Postgres입니다.

## 결정

- 러닝 기록 API는 소유자 전용이다. POST는 선택적 UUID id를 받아 새 기록은 201, 같은 소유자의 재시도는 덮어쓰지 않고 저장된 기록을 200으로, 다른 소유자의 id는 일반적인 409를 돌려준다(id 없으면 서버 생성, 구버전 호환). 제목/메모 기본값은 '오늘의 러닝'/'', source 기본 gps, speed_samples 기본 []. PATCH는 title/note만 받고 생략 필드는 유지한다. DELETE는 기록을 지우고 그 러닝이 차지한 칸을 이전 주인에게 돌려준다. 클라이언트가 거리·시각을 직접 보내므로 새 기록은 자기 일관성을 가져야 한다: 미래에 시작/종료할 수 없고, 활동 시간이 시작~종료 사이에 들어오며, 거리가 경로 길이보다 길지 않고, 평균 속도가 달리기 속도 안이어야 한다. (`backend/runs.py`)
- POST 기록 저장 시 동시 재시도가 최초 조회와 INSERT 사이에 먼저 저장할 수 있으므로, IntegrityError 시 롤백 후 기존 기록을 다시 조회해 멱등 응답을 돌려준다. (`backend/runs.py`)
- 경로 좌표는 [위도, 경도] 순서이며, 유한하지 않은 값(NaN/Infinity)은 검증 단계에서 거절해 JSON 저장소에 들어가지 않게 한다. (`backend/schemas.py`)
- 시각은 UTC로 통일해 저장하고 반환한다. 시간대 없는 값(SQLite에서 읽은 값 포함)은 UTC로 간주한다. (`backend/schemas.py`)
- 로그인 실패 시 없는 아이디와 틀린 비밀번호를 구분해 알려주지 않는다(계정 열거 방지). (`backend/tests/test_auth.py`)
- 마지막으로 확인한 계정 정보를 기기에 저장해 두고, 앱을 열 때 서버 확인을 기다리지 않고 그 계정으로 바로 화면을 띄운다(서버 확인은 뒤에서 진행). (`frontend/src/components/AuthProvider.tsx`)
- 로그아웃은 서버 요청이 실패하더라도 이 기기에서는 반드시 토큰을 지우고 로그아웃 처리한다. 서버에 세션이 남지 않도록 로그아웃 요청과 '빼앗긴 땅 확인함' 요청은 보낼 토큰과 함께 기기에 남겨 두고(outbox), 앱을 다시 열거나 인터넷이 다시 연결되면 서버가 응답할 때까지 다시 보낸다. 서버가 4xx로 답하면(이미 끝난 세션 등) 더 보내지 않는다. 지난 토큰으로 보내는 요청이므로 401이 와도 지금 로그인한 세션을 끊지 않도록 토큰을 헤더에 직접 실어 보낸다. (`frontend/src/services/outbox.ts`)
- 회원가입은 계정을 먼저 만든 뒤 프로필을 입력받는다. 이미 쓰이는 아이디를 사용자가 프로필을 다 채우기 전에 알려 주기 위해서다. (`frontend/src/screens/AuthScreen.tsx`)
- Android 앱은 자체 WebView origin에서 실행되므로 배포된 API 주소로 직접 접속하고, 웹은 같은 origin의 /api를 사용한다. (`frontend/src/services/auth.ts`)
- 요청이 일정 시간 이상 응답이 없으면 끊고 재시도할 수 있게 한다. 러닝 저장은 같은 ID로 다시 보내도 서버에서 한 번만 저장되므로(멱등) 재시도가 안전하다. (`frontend/src/services/auth.ts`)
- 시연 계정은 시연용 사이트(별도 Vercel 프로젝트 + Neon demo 브랜치) 빌드에서만 VITE_DEMO_LOGIN="아이디:비밀번호"로 주입한다. 실서비스 빌드에는 없다. (`frontend/src/services/demoSite.ts`)
- VITE_DEMO_LOGIN 값이 없는 실서비스 빌드에서는 시연 계정이 null이다. (`frontend/src/services/demoSite.ts`)
