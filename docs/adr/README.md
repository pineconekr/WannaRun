# 설계 결정 기록 (ADR)

코드에는 주석을 두지 않습니다(`npm run lint:comments`). 코드만 봐서는 알 수 없는 중요한 결정은 여기 남깁니다.

- 파일 이름: `NNNN-주제.md`, 번호는 이어서 붙입니다.
- 형식: 제목, 상태(채택·대체됨·폐기와 날짜), 맥락(왜 결정이 필요했나), 결정(한 줄에 하나, 근거가 된 숫자와 이유를 함께, 끝에 관련 파일).
- 결정을 바꾸면 같은 커밋에서 해당 줄을 고치거나, 새 ADR을 쓰고 옛 ADR 상태를 "대체됨"으로 바꿉니다.
- 주석을 정리할 때는 `/delete-comment` 스킬(`.claude/skills/delete-comment`)을 따릅니다.

| 번호 | 주제 |
|---|---|
| [0001](0001-territory-rules.md) | 영토 규칙 |
| [0002](0002-run-tracking.md) | 러닝 측정 |
| [0003](0003-zombie-mode.md) | 좀비 모드 |
| [0004](0004-map-rendering.md) | 지도 표시 |
| [0005](0005-design-system.md) | 디자인 시스템 |
| [0006](0006-navigation-and-state.md) | 화면 이동과 상태 |
| [0007](0007-api-and-auth.md) | API와 인증 |
| [0008](0008-ranking-and-board.md) | 랭킹과 전국 상황판 |
| [0009](0009-data-and-migrations.md) | 데이터, 마이그레이션, 시연 데이터 |
| [0010](0010-raids.md) | 빼앗긴 땅 다시보기 |
| [0011](0011-privacy.md) | 위치와 개인정보 |
| [0012](0012-testing.md) | 테스트와 빌드 |
