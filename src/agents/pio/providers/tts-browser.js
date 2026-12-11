// Browser Korean voice provider. API credentials and AI availability are unrelated.
export function ttsBrowser({lang='ko-KR',rate=1.05,pitch=1.15,volume=1,voiceName=''}={}){
 const synth=typeof window!=='undefined'?window.speechSynthesis:null;
 const settings={lang,rate,pitch,volume,voiceName};let active=null,wantedPause=false;
 const stats={requested:0,started:0,completed:0,failed:0,lastError:null,lastText:null};
 const voices=()=>synth?.getVoices()??[];
 function pick(){const list=voices();return list.find(v=>settings.voiceName&&v.name===settings.voiceName)||list.find(v=>!settings.voiceName&&v.lang?.toLowerCase().startsWith('ko')&&/yuna|유나|서연/i.test(v.name))||list.find(v=>v.lang===settings.lang)||list.find(v=>v.lang?.toLowerCase().startsWith(settings.lang.slice(0,2).toLowerCase()))||null;}
 return {
 name:'browser-speech-synthesis',isAvailable:()=>!!synth&&typeof window.SpeechSynthesisUtterance==='function',
 listVoices:()=>voices().map(v=>({name:v.name,lang:v.lang,local:v.localService})),
 configure(next={}){Object.assign(settings,next);},get settings(){return {...settings};},
 get diagnostics(){return {...stats,paused:!!synth?.paused,wantedPause,available:!!synth,koreanVoices:voices().filter(v=>v.lang?.toLowerCase().startsWith('ko')).length};},
 speak(text,{onStart,signal,emotion='none'}={}){
  if(signal?.aborted)return Promise.resolve();
  if(!synth)return Promise.reject(Error('speechSynthesis unavailable'));
  active?.finish();synth.cancel();
  // cancel() does not clear Chromium's global paused flag. Never pause an idle engine.
  if(!wantedPause)synth.resume();
  return new Promise((resolve,reject)=>{
   const u=new window.SpeechSynthesisUtterance(text),voice=pick();if(voice)u.voice=voice;
   Object.assign(u,{lang:voice?.lang||settings.lang,rate:Math.min(1.25,settings.rate*(emotion==='warn'?1.04:1)),pitch:Math.min(1.7,settings.pitch*(emotion==='warn'?.96:emotion==='greet'?1.03:1)),volume:settings.volume});
   stats.selectedVoice=voice?.name??null;stats.effectiveRate=u.rate;stats.effectivePitch=u.pitch;
   let done=false,started=false,timer=null,startTimer=null,remaining=Math.min(14000,4000+text.length*180),armedAt=0;
   const job={utterance:u,finish,pause(){clearTimeout(timer);clearTimeout(startTimer);remaining=Math.max(0,remaining-(Date.now()-armedAt));},resume(){arm();if(!started)watchStart();}};
   function finish(error){if(done)return;done=true;clearTimeout(timer);clearTimeout(startTimer);signal?.removeEventListener('abort',abort);if(active===job)active=null;if(error){stats.failed++;stats.lastError=error.message;reject(error);}else resolve();}
   function arm(){clearTimeout(timer);armedAt=Date.now();timer=setTimeout(()=>{synth.cancel();finish(Error('tts-end-timeout'));},remaining);}
   function watchStart(){clearTimeout(startTimer);startTimer=setTimeout(()=>{if(done||started||wantedPause)return;synth.cancel();finish(Error('tts-start-timeout'));},2500);}
   function abort(){if(active===job)synth.cancel();finish();}
   active=job;stats.requested++;stats.lastText=text;stats.lastError=null;
   u.onstart=()=>{if(done)return;started=true;clearTimeout(startTimer);stats.started++;onStart?.();};
   u.onend=()=>{if(done)return;stats.completed++;finish();};
   u.onerror=e=>{if(done)return;finish(Error(e.error||'tts-error'));};
   signal?.addEventListener('abort',abort,{once:true});
   arm();watchStart();try{synth.speak(u);if(wantedPause){job.pause();synth.pause();}}catch(e){finish(e);}
  });
 },
 pause(){wantedPause=true;if(active){active.pause();synth?.pause();}},
 resume(){wantedPause=false;synth?.resume();active?.resume();},
 stop(){wantedPause=false;active?.finish();synth?.cancel();synth?.resume();}
 };
}
