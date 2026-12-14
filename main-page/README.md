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


## 메인만 배포

메인: https://dsd2-hixbox.github.io/HIXBOX/
지진: https://jinseulgi.github.io/HIXBOX-earthquake/

메인 배포에는 소개 화면·캐릭터·선택 로비·소개용 학교 모형만 포함합니다.
지진 버튼은 독립 GitHub Pages로 이동합니다. 다른 세 콘텐츠의 기존 선택 이벤트는 유지합니다.
팀별 배포 주소가 준비되면 src/scenario-links.js에 해당 id의 HTTPS 주소를 추가합니다.

저장소 루트에서:
git lfs pull --include=main-page/hero-school.glb
npm ci --prefix main-page
npm test --prefix main-page
node main-page/scripts/build-site.mjs

배포할 폴더는 main-page/dist/입니다.
소개용 학교 모형은 원본 SHA-256 검증을 유지한 gzip 분할 파일로 제공하며, 학교 체험용 GLB·충돌·지진 스토리를 복사하지 않습니다.
GitHub Pages 소스는 HIXBOX 저장소의 gh-pages 브랜치입니다. 편집 소스는 main-page 브랜치에 유지합니다.
현재 지진 편집 소스와 자동 배포 설정은 개인 저장소 https://github.com/jinseulgi/HIXBOX-earthquake 에 있습니다. 기존 팀 earthquake 브랜치와 팀 지진 사이트는 보존합니다.
API 키는 어느 정적 저장소에도 넣지 않습니다.
