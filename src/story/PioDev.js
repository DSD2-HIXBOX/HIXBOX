export function installPioDev({bridge,ui}){
 const host=document.querySelector('#earthquake-dev');if(!host)return;
 host.style.maxHeight='75vh';host.style.overflowY='auto';
 const panel=document.createElement('details');panel.open=true;panel.dataset.pioIgnore='';
 const heading=document.createElement('summary');heading.textContent='삐오 연결 테스트';panel.append(heading);
 const output=document.createElement('pre');output.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px';
 function button(label,run){const b=document.createElement('button');b.textContent=label;b.type='button';b.onclick=()=>{try{Promise.resolve(run()).catch(e=>{bridge.status.lastError=e.message;});}catch(e){bridge.status.lastError=e.message;}};panel.append(b);return b;}
 button('삐오 등장',()=>bridge.enter());button('삐오 퇴장',()=>bridge.exit());
 button('인사 · 손 흔들기',()=>bridge.pio.playAnimation('greet'));
 button('이동 애니메이션',()=>{const n=bridge.world.nav;for(const angle of[0,Math.PI/2,-Math.PI/2,Math.PI]){const dir=n.direction.clone().applyAxisAngle({x:0,y:1,z:0},angle),target=n.position.clone().addScaledVector(dir,1.2),p=n.collision.trace(n.position,target,{heightTolerance:Infinity});if(p){bridge.world.guideTo(p);return;}}bridge.status.lastError='주변에 안전한 이동 공간이 없습니다.';});
 for(const [mode,label]of[['idle','월드: 대기'],['lead','월드: 앞서 이동'],['talk','월드: 대화'],['stop','월드: 이동 정지']])button(label,()=>bridge.world.setMode(mode));
 const destination=document.createElement('input');destination.setAttribute('aria-label','삐오 월드 목적지 X Y Z');destination.placeholder='월드 목적지 X, Y, Z';panel.append(destination);button('월드: 목적지 안내',()=>{const p=destination.value.split(/[ ,]+/).map(Number);if(p.length===3&&p.every(Number.isFinite))bridge.world.guideTo(p);});
 button('경고 모션',()=>bridge.pio.playAnimation('warn'));
 for(const [preset,label]of[['classroom','검증 위치: 교실'],['corridor','검증 위치: 복도'],['stairs','검증 위치: 계단'],['field','검증 위치: 운동장']])button(label,()=>{const url=new URL(location.href);url.searchParams.set('dev','1');url.searchParams.set('pioPreview',preset);for(const key of['outdoorPreview','exterior','elevatorPreview'])url.searchParams.delete(key);location.href=url.href;});
 const line=document.createElement('input');line.type='text';line.value='안녕! 나는 삐오야. 지금은 연결 테스트 중이야.';line.setAttribute('aria-label','삐오 테스트 대사');panel.append(line);
 button('지정 대사 말하기',()=>bridge.say(line.value));button('말하기 중지',()=>bridge.stop());
 const voiceSelect=document.createElement('select');voiceSelect.setAttribute('aria-label','삐오 음성 종류');panel.append(voiceSelect);
 let voiceSignature='';const syncVoices=()=>{const state=bridge.getState(),voices=(state.voices??[]).filter(v=>v.lang.toLowerCase().startsWith('ko')),signature=JSON.stringify(voices);if(signature===voiceSignature)return;voiceSignature=signature;voiceSelect.replaceChildren();const automatic=document.createElement('option');automatic.value='';automatic.textContent='한국어 자동 · 밝은 기본 목소리';voiceSelect.append(automatic);for(const v of voices){const o=document.createElement('option');o.value=v.name;o.textContent=v.name;voiceSelect.append(o);}voiceSelect.value=state.voiceSettings?.voiceName??'';};syncVoices();voiceSelect.onchange=()=>bridge.configureVoice({voiceName:voiceSelect.value});
 function slider(key,label,min,max){const wrap=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');wrap.textContent=label;input.type='range';input.min=min;input.max=max;input.step='.01';input.value=(bridge.getState().voiceSettings??{})[key]??(key==='pitch'?1.34:.93);input.setAttribute('aria-label',label);out.textContent=input.value;input.oninput=()=>{out.textContent=input.value;bridge.configureVoice({[key]:Number(input.value)});};wrap.append(input,out);panel.append(wrap);}
 slider('pitch','삐오 음높이',.8,1.7);slider('rate','삐오 말하기 속도',.8,1.2);
 button('목소리 미리 듣기 · 일반',()=>bridge.say(line.value));button('목소리 미리 듣기 · 긴급',()=>bridge.say('잠깐! 흔들릴 때 밖으로 뛰어나가면 위험해!',{motion:'warn'}));button('목소리 미리 듣기 · 칭찬',()=>bridge.say('잘했어! 안전한 행동을 정말 잘 기억했구나!',{motion:'greet'}));
 button('마이크 한 마디 듣기',()=>bridge.listenOnce());button('마이크 끄기',()=>bridge.pio.mic.disable());
 button('AI 연결 상태 확인',()=>bridge.refreshConnection());
 const question=document.createElement('input');question.type='text';question.value='왜 창문에서 떨어져 있어야 해?';question.setAttribute('aria-label','삐오 AI 질문');panel.append(question);
 button('AI 질문 보내기',()=>bridge.ask(question.value));
 panel.append(output);host.append(panel);
 const draw=()=>{if(document.hidden||!panel.open)return;syncVoices();const s=bridge.getState();output.textContent=JSON.stringify({AI:s.api,키설정:s.configured,실제응답확인:s.verified,model:s.model,상태:s.phase,음성재생:s.voicePlaying,음성상태:s.voice,목소리설정:s.voiceSettings,마이크지원:s.pio.providers.sttAvailable,듣는중:s.pio.listening,인식:s.lastTranscript,모션:s.pio.character,월드:s.world,오류:s.lastError},null,1);};draw();
 const timer=setInterval(draw,1000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
