export const fireEscapeStages = [
  {number: 1, title: '화재 발생', goal: '교실의 화재경보와 안내 방송을 확인하세요.', caption: '화재가 발생했습니다.\n교실에 화재경보가 울리고 있어요.'},
  {number: 2, title: '교실 안 상황', goal: '교실에서 대피하세요.', caption: '화재경보가 울린 뒤,\n교실 안의 상황이 달라지고 있어요.'},
  {number: 3, title: '번지는 연기', goal: '연기를 피해 대피하세요.', caption: '연기가 교실 안쪽으로 스며들고 있어요.'},
  {number: 4, title: '무사히 학교 밖까지 대피하기', goal: '계단을 내려가 정문으로 나가세요.'},
  {number: 5, title: '119에 신고하기', goal: '안전한 곳에서 119에 모의 신고를 하세요.'},
];


export function evaluateFireEscape(events) {
  if (!events.includes('completed')) return;
  const did = action => events.includes(action);
  const review = [];
  function note(title, action, tip) { review.push({title, action, tip}); }
  if (did('heard-alarm')) {
    note('화재경보', '화재경보와 안내방송이 나왔어요.', '선생님과 안내방송의 지시에 따라 대피해요.');
  }
  if (did('left-classroom')) {
    note('교실 대피', did('selected-belonging') ? '교실에서 소지품을 선택했어요.' : '교실에서 소지품을 두고 나왔어요.',
      '가방과 소지품은 두고 안전한 대피로로 이동해요.');
  }
  if (did('encountered-smoke')) {
    let action = '연기가 있는 구역을 지났어요.';
    if (did('protected-in-smoke')) action = '자세를 낮추고 소매로 코와 입을 가렸어요.';
    else if (did('upright-smoke')) action = '짙은 연기에서 자세를 낮추라는 안내를 받았어요.';
    note('연기 속 이동', action, '연기가 많으면 몸을 낮추고 코와 입을 가린 채 안전한 곳으로 이동해요.');
  }
  if (did('wrong-route')) {
    note('대피 방향', '잘못된 방향으로 가서 파이의 안내를 받았어요.', '비상구 표지와 선생님의 안내를 따라가요.');
  }
  if (did('selected-elevator') || did('descended-stairs')) {
    let action = did('selected-elevator') ? '엘리베이터를 선택했어요.' : '계단을 내려갔어요.';
    if (did('selected-elevator') && did('descended-stairs')) action = '엘리베이터를 선택한 뒤 계단으로 내려갔어요.';
    note('계단 이용', action, '화재가 났을 때는 엘리베이터를 타지 말고 계단으로 대피해요.');
  }
  if (did('reached-outside')) {
    note('학교 밖으로 대피', '정문을 지나 학교 밖으로 나왔어요.', '안전한 곳으로 이동한 뒤 건물 안으로 다시 들어가지 않아요.');
  }
  if (did('reported-fire')) {
    note('119 신고', '학교 이름과 불이 났다는 사실을 말했어요.', '안전한 곳에서 119에 전화해 위치와 상황을 알려요.');
  }
  return {title: '미션 완료', review, renderQuiz: renderFireEscapeQuiz};
}

const fireEscapeQuestions = [
  {
    prompt: '교실에서 대피할 때 가방은 어떻게 할까요?',
    choices: ['가방을 챙겨서 나가요.', '가방은 두고 바로 대피해요.', '친구가 가방을 챙길 때까지 기다려요.'],
    answer: 1,
    explanation: '소지품을 챙기느라 대피가 늦어지지 않도록 해요.',
  },
  {
    prompt: '이 체험에서 연기가 짙을 때 어떤 동작을 했나요?',
    choices: ['허리를 낮추고 소매로 코와 입을 가렸어요.', '서서 팔을 흔들었어요.', '허리를 펴고 빠르게 뛰었어요.'],
    answer: 0,
    explanation: '체험에서는 C로 허리를 낮추고 F로 코와 입을 가렸어요.',
  },
  {
    prompt: '비상계단으로 안전하게 갈 수 있다면 어느 쪽으로 대피할까요?',
    choices: ['엘리베이터', '가까운 교실', '비상계단'],
    answer: 2,
    explanation: '화재가 나면 엘리베이터가 멈출 수 있어요. 이용할 수 있는 비상계단으로 대피해요.',
  },
  {
    prompt: '학교 밖 안전한 곳에 도착했어요. 불이 난 사실을 어디에 알릴까요?',
    choices: ['119', '친구에게만', '학교 방송실로 다시 들어가서'],
    answer: 0,
    explanation: '안전한 곳에서 119에 전화해요.',
  },
  {
    prompt: '119에 신고할 때 어떤 내용을 알려야 할까요?',
    choices: ['내가 좋아하는 과목', '학교 이름이나 주소와 불이 났다는 사실', '학교 이름만'],
    answer: 1,
    explanation: '소방대가 찾아올 수 있도록 어디에서 무슨 일이 났는지 말해요.',
  },
];

function renderFireEscapeQuiz() {
  const panel = document.createElement('section');
  panel.className = 'fire-quiz';
  let index = 0;
  let correct = 0;

  function button(text, primary = false) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    if (primary) control.className = 'hix-primary';
    return control;
  }

  function showQuestion(moveFocus = true) {
    panel.replaceChildren();
    const heading = document.createElement('h3');
    heading.tabIndex = -1;
    if (index === fireEscapeQuestions.length) {
      heading.textContent = '복습 퀴즈 완료';
      const score = document.createElement('p');
      score.textContent = `5문제 중 ${correct}문제를 맞혔어요.`;
      const retry = button('다시 풀기', true);
      retry.onclick = () => {
        index = 0;
        correct = 0;
        showQuestion();
      };
      panel.append(heading, score, retry);
    } else {
      const {prompt, choices, answer, explanation} = fireEscapeQuestions[index];
      const progress = document.createElement('p');
      progress.className = 'fire-quiz-progress';
      progress.textContent = `${index + 1} / ${fireEscapeQuestions.length}`;
      heading.textContent = prompt;
      const options = document.createElement('div');
      options.className = 'fire-quiz-options';
      const feedback = document.createElement('p');
      feedback.className = 'fire-quiz-feedback';
      feedback.setAttribute('role', 'status');
      const next = button(index + 1 === fireEscapeQuestions.length ? '점수 보기' : '다음 문제', true);
      next.hidden = true;
      next.onclick = () => { index++; showQuestion(); };
      for (const [choiceIndex, choice] of choices.entries()) {
        const option = button(choice);
        option.onclick = () => {
          const right = choiceIndex === answer;
          correct += Number(right);
          for (const control of options.children) control.disabled = true;
          feedback.textContent = right ? `정답이에요! ${explanation}`
            : `정답은 ‘${choices[answer]}’예요. ${explanation}`;
          next.hidden = false;
          next.focus();
        };
        options.append(option);
      }
      panel.append(progress, heading, options, feedback, next);
    }
    if (moveFocus) heading.focus();
  }

  showQuestion(false);
  return panel;
}
