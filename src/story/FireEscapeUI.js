export const fireEscapeStages = [
  {number: 1, title: '화재 발생', goal: '교실의 화재경보와 안내 방송을 확인하세요.', caption: '화재가 발생했습니다.\n교실에 화재경보가 울리고 있어요.'},
  {number: 2, title: '교실 안 상황', goal: '교실에서 대피하세요.', caption: '화재경보가 울린 뒤,\n교실 안의 상황이 달라지고 있어요.'},
  {number: 3, title: '복도 상황', goal: '창이나 열린 출입문을 통해 복도를 살펴보세요.', caption: '복도 한쪽에서 연기가 보이기 시작해요.', progress: 0},
  {number: 4, title: '번지는 연기', goal: '연기를 피해 대피하세요.', caption: '연기가 교실 안쪽으로 스며들고 있어요.'},
];

export function evaluateFireEscape(events) {
  if (!events.includes('completed')) return;
  const selectedBelonging = events.includes('selected-belonging');
  return {
    stars: selectedBelonging ? 2 : 3,
    strengths: ['교실 문을 통과해 복도의 연기 구간을 벗어났어요.'],
    improvements: selectedBelonging ? ['화재가 났을 때는 소지품을 두고 대피해요.'] : [],
  };
}
