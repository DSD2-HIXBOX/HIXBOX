# HIXBOX 공통 UI 연결

`src/common-ui/`를 공통 소스로 유지합니다. 팀원 브랜치에서는 시나리오 진입점에 연결 코드를 두고, 에이전트와 평가 기준은 각 재난 소스에서 제공합니다. 이 브랜치의 `index.html`과 `src/explore/main.js` 변경은 학교 자유 탐색 예시입니다. 팀원 브랜치의 화면 진입 파일은 그대로 두고 해당 진입점에서 아래 인터페이스를 연결하세요.

| 연결 시점 | 인터페이스 |
| --- | --- |
| 체험 시작 | `createCommonUI({ scenario, agent, extraControls, onPause, onInputLock, onRestart, onHome, evaluate, playWarning })` 이후 `show()`, 최초에만 `introduction()` |
| 게임 루프 | `paused`일 때 시뮬레이션 스텝과 타이머를 멈추고 렌더링만 진행합니다. 재개 시 멈춘 시간을 다음 프레임의 델타에 포함하지 않습니다. 진행 중에 `tick(ms)`를 호출합니다. |
| 미션 진입과 완료 | `mission({ title, goal })`, `completeMission(nextMission)`. 마지막 미션이면 다음 값은 생략합니다. |
| 상호작용 | `hint(label, key)`에 기존 거리·가림 검사를 통과한 대상만 전달합니다. 대상이 사라지면 `hint(null)`을 호출합니다. |
| 3D 테두리 | `createOutlines(accents[scenario], resolveMesh)`, `update(selectable, aimed, elapsedMs)`. `resolveMesh`는 대상을 표시용 Three.js 오브젝트로 변환합니다. `aimed`는 기존 가림 검사를 통과한 대상으로 설정하고, 선택 종료 시 목록에서 제거합니다. |
| 에이전트 | `speak({ text, kind, expression, timeoutMs })`. 중요한 조작 및 교육 안내에만 `kind: 'instruction'`을 전달합니다. `onInputLock`에서 이동과 상호작용을 함께 막고 눌린 키 상태를 초기화합니다. |
| 긴급 경고 | 기존 재난 발생·종료 이벤트에서 `warning(message)`, `warning(null)`을 전달합니다. |
| 행동 분석 및 종료 | 실제 플레이어 이벤트를 `record(event)`로 기록합니다. `evaluate(events)`는 `{ stars, strengths, improvements }`를 반환합니다. 기존 종료 이벤트에서 `finish()`를 호출합니다. |
| 화면 종료 | `destroy()`로 DOM과 음성 상태를 정리합니다. |

`scenario` 값은 `earthquake`, `fire-escape`, `extinguisher`, `flood`입니다. `agent`의 `name`, `image`, `expressions`, `play`는 해당 재난이 제공합니다. 3D 에이전트 모델과 표정 상태는 기존 장면에서 관리합니다. 음성 재생 함수 `play({ text, expression, volume })`는 `finished` Promise와 `pause()`, `resume()`, `stop()`, `setVolume(volume)`을 반환합니다. 완료, 오류, 제한 시간 만료 시 조작 권한을 복구합니다. 자막은 발화 단위로 1~2줄 분량을 전달합니다. `playWarning`도 같은 미디어 인터페이스를 사용합니다.

학교 탐색은 PC DOM UI 적용 예시입니다. 몰입형 XR에서 같은 UI를 표시하려면 별도 XR 렌더링 연결이 필요합니다. 각 재난에서 미션, 음성, 경고와 평가 데이터를 연결한 뒤 기존 HUD의 중복 표시를 정리하세요.

개발 모드 실행 방법과 재난별 에이전트 리소스 등록 방식은 [공통 UI 가이드](../COMMON_UI_GUIDE.md)에 있습니다.
