# RE:ACT · 안전 행동 소개 및 교실 로비

Node.js 22 LTS에서 `npm install` 후 `npm run dev`로 실행합니다.
첫 소개 화면 오른쪽에는 `학교 모델링/school.glb` 원본 3D 학교가 표시되며, 자동 회전하고 마우스 드래그로 회전할 수 있습니다. 소개 페이지를 아래로 스크롤하면 기존 3D 교실 체험 화면에 도달합니다. WASD로 학생을 움직이거나 교실 화면 위에서 방향키를 사용할 수 있습니다. 정면 칠판의 분필 카드는 왼쪽부터 화재, 소화기, 지진, 홍수에 대응합니다. 카드에 키보드 포커스를 두고 Enter 또는 Space로도 선택할 수 있습니다.
오른쪽 상단 메뉴에서 소개·캐릭터·체험 영역으로 이동할 수 있습니다. 시작 메뉴는 페이지 맨 아래로 이동하고, 사람 아이콘을 누르면 팀원 학번과 이름이 표시됩니다.

- `src/scene.js`에서 교실, 학생, 분필 테두리를 생성합니다.
- `src/hero-model.js`에서 `학교 모델링/school.glb`를 불러와 소개 화면의 투명 캔버스에 표시합니다.
- `src/movement.js`에서 가구 배치 및 충돌 영역을 정의합니다.
- `src/missions.js`에서 카드 순서와 식별자를 관리합니다.
- 카드를 선택하면 window에서 `mission-select` 이벤트가 발생합니다. 추후 시뮬레이션을 연결할 때 `event.detail.id`로 대상 훈련을 구분합니다.

`npm test`로 카드 순서와 이동·충돌을 검사하고 `npm run build`로 배포용 파일을 생성합니다.

## HIXBOX 소개 페이지와 학교 체험 함께 빌드

저장소 루트에서 다음을 실행합니다.

```sh
git lfs pull
npm ci
npm ci --prefix main-page
node main-page/scripts/build-site.mjs
npm --prefix main-page run preview
```

배포할 폴더는 `main-page/dist/`입니다. 배포 루트 `/`에서 RE:ACT 소개 페이지가 열리고, **체험 시작하기**를 누르면 같은 페이지 맨 아래의 시작 섹션(`#start`)으로 이동합니다. 기존 학교 탐색 화면은 별도 주소 `/school/`에서 열 수 있습니다. 소개 페이지의 로비와 네 재난 선택 이벤트는 원본대로 유지됩니다.
