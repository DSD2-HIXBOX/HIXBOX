// Evaluate authoritative actions of this run, never old UI/event audit records.
export function evaluateEarthquake(s){
 const strengths=[],improvements=[],p=s.preparation,r=s.route,q=s.quake,e=s.exit;
 const protectedHead=['bag','arms'].includes(p.headProtection),sheltered=q.outcome==='completed',aftershock=r.aftershock.outcome==='completed',stairs=r.choice==='stairs'&&r.floorReached;
 let score=0;
 function feedback(ok,points,good,fix){if(ok){score+=points;strengths.push(good);}else improvements.push(fix);}
 feedback(sheltered,30,'흔들리는 동안 책상 아래로 대피해 몸을 보호했어요.','지진이 나면 튼튼한 책상 아래에서 머리와 몸을 보호하세요.');
 feedback(protectedHead,20,p.bagId?'가방으로 머리를 보호하며 대피했어요.':'가방이 없어도 팔로 머리를 보호했어요.','가방이나 팔로 머리를 보호하며 이동하세요.');
 feedback(aftershock,25,'여진 때 안전한 위치에서 몸을 낮추고 머리를 보호했어요.','여진 때 창문과 낙하물에서 떨어져 몸을 낮추고 머리를 보호하세요.');
 feedback(stairs,15,'엘리베이터 대신 계단으로 1층에 도착했어요.','지진 대피에는 엘리베이터 대신 계단을 이용하세요.');
 feedback(s.finale.arrived,5,'건물과 창문에서 떨어진 운동장 안전 구역에 도착했어요.','건물·창문·담벼락에서 떨어진 넓은 장소로 대피하세요.');
 const wrong=new Set([...s.incorrect.map(a=>a.reason??a.action),...q.choices.filter(c=>c.result==='incorrect').map(c=>c.kind)]);
 const lessons=[['outside','흔들리는 동안 교실 밖으로 뛰어나가지 마세요.'],['bookcase','책장은 넘어지거나 물건이 떨어질 수 있어요.'],['window','유리창에서 떨어져 몸을 보호하세요.'],['choose_elevator','엘리베이터는 정전·고장으로 갇힐 수 있어요.'],['aftershock_window','여진 때 유리창 근처를 피하세요.'],['aftershock_bookcase','여진 때 책장 근처를 피하세요.'],['aftershock_falling','여진 때 낙하물 근처를 피하세요.']];
 for(const[key,text]of lessons)if(wrong.has(key)||key==='choose_elevator'&&r.incorrect.length)improvements.push(text);
 const wrongCount=s.incorrect.filter(a=>a.action!=='aftershock_finished').length;score-=Math.min(10,wrongCount*2);
 const timedOut=p.timedOut||r.timedOut||e.timedOut;if(!timedOut)score+=5;else improvements.push('준비와 이동에 시간이 걸렸어요. 뛰지 말고 올바른 안전 행동을 유지하며 대피하세요.');
 if(!improvements.length)strengths.push('배운 안전 행동을 차분하게 끝까지 실천했어요.');
 return {stars:score>=85&&sheltered&&protectedHead&&aftershock&&stairs?3:score>=55?2:1,score:Math.max(0,score),strengths,improvements,records:{correct:s.correct.length,incorrect:s.incorrect.length,sheltered,headProtection:p.headProtection,bagId:p.bagId,aftershock:r.aftershock.outcome,route:r.choice,timedOut:{preparation:p.timedOut,route:r.timedOut,exit:e.timedOut},evacuationSeconds:p.elapsed+r.elapsed+e.elapsed+s.finale.elapsed}};
}
