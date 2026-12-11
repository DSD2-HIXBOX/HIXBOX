import {isIntroConversation} from './IntroConversation.js';
export const isSafeConversation=s=>s.stage===7&&s.finale?.arrived&&s.finale.phase==='complete';
export const isFreeConversation=s=>isIntroConversation(s)||isSafeConversation(s);
export const isEvacuating=s=>s.started&&s.stage>=2&&!isSafeConversation(s);
export const canUseResultChat=(s,ui)=>isSafeConversation(s)&&ui.page==='result';
export const canHearDialogue=(s,ui)=>!ui.paused||canUseResultChat(s,ui);
