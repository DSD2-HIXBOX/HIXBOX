export const accents = Object.freeze({
  earthquake: '#E9B949',
  'fire-escape': '#F07865',
  extinguisher: '#A78BFA',
  flood: '#56B4F5',
});

export const controls = Object.freeze([
  ['W, A, S, D', '이동'],
  ['마우스', '시점 변경'],
  ['E', '사물 상호작용'],
  ['ESC', '일시 정지'],
]);

export const timing = Object.freeze({
  missionEnter: 300,
  missionFade: 250,
  missionComplete: 1500,
  agentExit: 250,
  outline: 200,
});

export const scenarios = Object.freeze({
  earthquake: { label: '지진', agentName: '삐오' },
  'fire-escape': { label: '화재 대피', agentName: '파이' },
  extinguisher: { label: '소화기 사용법', agentName: '소소' },
  flood: { label: '홍수', agentName: '버블봇' },
});

export function resolveAgent(scenario, assets = {}) {
  return { ...assets, name: assets.name ?? scenarios[scenario]?.agentName };
}
