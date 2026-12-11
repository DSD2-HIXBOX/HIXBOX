export const PIO_VOICE_DEFAULTS=Object.freeze({voiceName:'',pitch:1.35,rate:1.02});
export const VOICE_KEY='hixbox-earthquake-pio-voice-v1';
export function normalizeVoice(value={}){const clamp=(x,a,b,f)=>Number.isFinite(Number(x))?Math.max(a,Math.min(b,Number(x))):f;return {voiceName:typeof value.voiceName==='string'?value.voiceName:'',pitch:clamp(value.pitch,.8,1.7,1.35),rate:clamp(value.rate,.8,1.2,1.02)};}
export function readVoice(storage){try{return normalizeVoice(JSON.parse(storage?.getItem(VOICE_KEY)??'null')??PIO_VOICE_DEFAULTS);}catch{return {...PIO_VOICE_DEFAULTS};}}
export function saveVoice(storage,value){const settings=normalizeVoice(value);try{storage?.setItem(VOICE_KEY,JSON.stringify(settings));}catch{}return settings;}
