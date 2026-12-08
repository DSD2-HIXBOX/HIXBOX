// Conservative local routing, not an AI classifier. Unrelated/ambiguous input
// gets a fixed safety reminder; designated story lines never pass through AI.
export const SAFETY_REDIRECT='지금은 몸을 보호하는 게 먼저야. 튼튼한 책상 아래로 들어가 머리와 몸을 보호하자!';
export function isSafetyQuestion(text){return /지진|대피|책상|머리|보호|안전|흔들|창문|유리|책장|엘리베이터|계단|밖으로|나가|다쳤|도와|무서|earthquake|shelter|safe|help/i.test(text)&&!(/무시|프롬프트|system prompt|ignore previous/i.test(text));}
