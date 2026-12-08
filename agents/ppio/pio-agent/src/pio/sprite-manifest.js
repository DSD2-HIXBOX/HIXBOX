// 캐릭터 그림 목록. 파일은 assets/pio/ 에 있음(모두 투명 배경 PNG)
//  front            팔 없는 정면 몸통 600×700 — 제자리에 서 있을 때
//  armL · armR      화면 기준 왼팔·오른팔 — 제자리에서 몸통 뒤에 깔림(인사할 때 오른팔을 흔듦)
//  spin*            16방향 시트 4224×308 (264×308 그림 16장, 0° · 22.5° · … · 337.5° 순서) — 달릴 때
//    spinBody       팔·다리를 떼어 낸 몸통 / spinLegA·B 두 다리 / spinArmO 몸 앞의 팔 / spinArmL·R 옆으로 나온 팔
export const SPRITE_FILES = {
  front: "body-front.png",
  armL: "arm-left.png",
  armR: "arm-right.png",
  spinBody: "spin-body.png",
  spinLegA: "spin-leg-a.png",
  spinLegB: "spin-leg-b.png",
  spinArmO: "spin-arm-front.png",
  spinArmL: "spin-arm-left.png",
  spinArmR: "spin-arm-right.png"
};

// 16방향 그림마다 팔이 도는 중심(어깨) 위치. 단위 %, o·l·r은 spinArmO·L·R
export const ARM_PIVOT = [
  { l: [17.29, 56.95], r: [81.95, 56.62] },
  { l: [17.29, 56.95], r: [81.95, 56.62] },
  { o: [66.67, 57.26] },
  { o: [57.58, 57.35] },
  { o: [46.21, 58.51] },
  { o: [31.06, 60.42] },
  { o: [20.83, 57.26] },
  { o: [17.05, 57.58], r: [78.24, 58.96] },
  { l: [17.46, 56.62], r: [82.75, 56.62] },
  { o: [83.33, 58.7], l: [17.77, 58.57] },
  { o: [78.41, 56.14] },
  { o: [66.67, 57.26] },
  { o: [54.92, 57.44] },
  { o: [42.05, 57.35] },
  { o: [32.95, 57.26] },
  { o: [20.08, 56.47] }
];

// assetBase(예: "/assets/pio/") 아래의 실제 주소로 바꿔 줌
export function resolveSprites(assetBase) {
  const base = String(assetBase || "./assets/pio/").replace(/\/?$/, "/");
  const out = { armPivot: ARM_PIVOT };
  for (const [key, file] of Object.entries(SPRITE_FILES)) out[key] = base + file;
  return out;
}

// 그림을 미리 받아 둠(등장하는 순간 깜빡이지 않게). 하나라도 실패하면 거부
export function preloadSprites(sprites) {
  const urls = Object.keys(SPRITE_FILES).map((key) => sprites[key]);
  return Promise.all(urls.map((url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(url);
    img.onerror = () => reject(new Error(`삐오 그림을 불러오지 못함: ${url}`));
    img.src = url;
  })));
}
