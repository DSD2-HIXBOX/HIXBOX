# HIXBOX 공통 UI 가이드

## 개발 모드 실행

```sh
npm run dev
```

개발 서버의 [학교 탐색 Dev Mode](http://127.0.0.1:5173/?dev=1)를 엽니다. 다른 포트로 실행했다면 해당 주소에 `?dev=1`을 붙입니다. 교실 로딩이 끝나면 우측의 **Dev Mode** 패널에서 테스트할 수 있습니다. 개발 모드에서는 패널을 마우스로 사용할 수 있도록 장면을 드래그해 시점을 변경합니다.

- **재난 유형**에서 강조색과 에이전트를 바꿉니다.
- **시작 조작 안내**, **미션 표시·변경·완료**, **테두리 발광**, **상호작용 키**를 개별 실행할 수 있습니다.
- **에이전트 등장·퇴장**, **음성·자막**, **정답·오답 피드백**, **긴급 경고·경고 끄기**를 확인할 수 있습니다. 연결된 에이전트 음성이 없을 때 **음성·자막**은 기존 대피 방송을 샘플로 재생합니다.
- **동시 표시**는 미션, 발광, 조작 키, 자막, 경고를 함께 표시합니다. **일시 정지**, **설정**, **결과 화면**도 바로 열 수 있습니다. **전체 초기화**는 테스트 상태를 지진 프리셋으로 되돌립니다. 결과 화면에서는 **다시 체험하기**를 통해 테스트 패널로 돌아갑니다.

Dev Mode는 Vite의 `import.meta.env.DEV`와 URL 조건이 모두 충족될 때만 불러옵니다. 배포 번들에는 테스트 코드, 화면, 테스트 데이터가 포함되지 않습니다. 학교 장면에서 테두리 테스트에 쓰는 물체도 개발 모드에서만 만들며 충돌·상호작용 판정에 등록하지 않습니다.

## 재난별 에이전트

| `scenario` | 에이전트 | 포인트 컬러 |
| --- | --- | --- |
| `earthquake` | 삐오 | `#E9B949` |
| `fire-escape` | 파이 | `#F07865` |
| `extinguisher` | 소소 | `#A78BFA` |
| `flood` | 버블봇 | `#56B4F5` |

기존 `createCommonUI({ scenario, agent })` 호출 방식은 계속 사용할 수 있습니다. 여러 재난을 한 화면에서 전환할 때는 `agents`에 재난별 기존 리소스를 전달하고 `ui.setScenario(id)`를 호출합니다. 같은 재난에 `agent`를 함께 전달하면 초기 재난에서 해당 값이 우선합니다.

```js
const ui = createCommonUI({
  scenario: 'flood',
  agents: { flood: existingFloodAgent },
});
```

각 에이전트 설정에서 `image`, `expressions`, `model`, `voice`를 전달할 수 있습니다. 자막은 `expressions[expression]` 또는 기본 `image`를 사용합니다. 모델은 기존 장면이 소유합니다. `onAgentChange(current, previous)`를 전달하면 UI를 처음 열거나 재난을 바꿀 때 활성 모델 교체를 연결할 수 있습니다. 발화 시에는 `setExpression(expression, model)` 어댑터에서 기존 표정 동작을 실행합니다. 자막 종료 시에는 `expression`이 `undefined`인 호출로 기본 표정 복귀를 알립니다. `play({ text, expression, volume, voice })` 어댑터는 기존 음원을 재생합니다. 각 재난의 실제 이미지·모델·음성이 연결되기 전에는 프로필 이름과 자막을 확인할 수 있습니다.

기존 게임 이벤트, 일시 정지, 음성 어댑터, 결과 기록 연결 방식은 [공통 UI 통합 안내](docs/common-ui.md)를 참고하세요.

## 미션 진행 표시

`ui.mission({ number, title, goal, progress })`의 `number`와 `progress`는 선택 사항입니다. 진행률은 0–100 사이의 숫자이며, 같은 미션의 진행률은 `ui.updateMissionProgress(value)`로 갱신합니다. 진행률이 제공된 카드에는 완료 시 100%가 표시됩니다. 기존 `title`과 `goal`만 전달하는 호출도 지원합니다.

## 재난별 선택 오브젝트 등록

`createOutlines(accents[scenario])`로 테두리 렌더러를 만들고, `createSelectionTargets(outlines)`에 대상 목록을 전달합니다. `target`에는 기존 상호작용 검사에서 반환하는 같은 Three.js 오브젝트를 사용하세요. 문짝마다 별도 피벗을 반환한다면 두 피벗을 등록하고 같은 `group` 키를 전달하세요. 피벗 아래 메시가 하나의 화면 마스크를 만들며 문과 함께 움직입니다. 충돌 프록시나 보이지 않는 히트 박스 대신 화면에 표시되는 메시를 연결하세요. 서로 다르면 `createOutlines(color, resolveMesh)`에서 반환 대상을 표시용 메시로 매핑할 수 있습니다.

```js
import { accents } from './common-ui/config.js';
import { createOutlines } from './common-ui/outline.js';
import { createSelectionTargets } from './common-ui/selection-targets.js';

const outlines = createOutlines(accents[scenario]);
const selection = createSelectionTargets(outlines);

// 체험 시작 때 해당 재난의 실제 교실 문을 등록합니다.
selection.setDefaults(startDoorLeaves.map(target => ({
  target,
  group: startDoor,
  canInteract: () => existingDoorPolicy(target),
})));

// 미션 변경 때 새 선택지를 한 번에 교체합니다.
selection.setChoices([
  { target: optionA, isSelectable: () => currentStepAllows(optionA) },
  { target: optionB, isSelectable: () => currentStepAllows(optionB) },
]);

// 기존 거리 및 가림 검사가 반환한 대상을 프레임마다 전달합니다.
const usable = selection.canInteract(nearHit) ? nearHit : null;
selection.update({ aimed: aimHit, inRange: usable, ms: deltaMilliseconds });
ui.hint(usable ? existingInteractionLabel(usable) : null, 'E');
// 기존 장면을 그린 직후 실루엣을 합성합니다.
outlines.render(renderer, scene, camera);

// 선택지 하나의 역할이 끝났을 때만 제거합니다.
selection.unregister(optionA);
```

`setChoices([])`는 이전 미션의 선택지를 모두 해제하고, `register({ target })`는 현재 목록에 하나를 추가합니다. `setDefaults`의 시작 문은 단계 교체 후에도 남습니다. 잠금·안전 규칙은 기존 스토리에서 판정하고, 같은 조건을 `canInteract`로 전달해 조작 안내에도 적용하세요. 잠긴 문을 테두리에서도 숨기는 단계는 `isSelectable`로 제어할 수 있습니다. 정답·오답 판정은 실제 상호작용 처리에 두고 두 선택지를 같은 설정으로 등록합니다.

Dev Mode에서 **시작 교실 문**, **여러 선택지**, **문 조준**, **문 접근**, **복도에서 보기**, **실외에서 보기**로 실제 모델을 확인할 수 있습니다. **테두리 켜기 / 끄기**로 표시 전후를 비교하고, **테두리 조정**에서 색상·두께·발광을 바꿀 수 있습니다.

### 최종 테두리 표시 규칙

실제 게임은 개발자 모드 없이도 테두리 두께 **2.5배**, 발광 강도 **2.0배**로 시작합니다. 두 값은 Dev Mode 슬라이더의 상한이며, Dev Mode 초기화도 같은 값으로 돌아갑니다. 각 팀은 시나리오의 기존 진입점에서 `createOutlines(accents[scenario])`만 호출하면 두 기본값을 적용받습니다. 진입점에서 별도의 `setStyle` 호출로 덮어쓰지 않고, 시작 교실 문은 `setDefaults`에, 단계별 대상은 `setChoices`에 전달합니다.

테두리 두께는 조준·접근 상태에서도 일정합니다. 조준하면 외곽광 강도가 높아지고 접근 판정을 통과하면 가장 밝게 표시됩니다. 실루엣과 외곽광에는 장면 깊이 검사가 모두 적용됩니다. 바깥 윤곽만 표시하려면 하나의 상호작용 오브젝트를 대표하는 모델 루트 또는 같은 `group`으로 묶인 문짝을 등록하세요. 기존 상호작용 코드와 `canInteract`에서 같은 사용 가능 조건을 사용하고, E키 동작과 정답 판정은 각 재난에서 처리합니다.

배포 빌드에는 Dev Mode가 포함되지 않습니다. 개발 서버의 `?dev=1`에서 **시작 교실 문**, **문 조준**, **문 접근**, **여러 선택지**를 확인할 수 있습니다. 렌더링 비용을 비교하려면 같은 시점에서 **테두리 켜기 / 끄기**를 전환하세요.
