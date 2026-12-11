export class StorySpeechLedger{
 constructor(){this.reset();}
 reset(){this.lines=new Map();}
 key(stage,text){return stage+':'+String(text).normalize('NFC').replace(/\s+/g,' ').trim();}
 has(stage,text){return this.lines.has(this.key(stage,text));}
 run(stage,text,play){const key=this.key(stage,text);if(this.lines.has(key))return this.lines.get(key);let resolve;const pending=new Promise(r=>resolve=r);this.lines.set(key,pending);try{Promise.resolve(play()).then(resolve,()=>resolve({reason:'error'}));}catch{resolve({reason:'error'});}return pending;}
}
