// 삐오의 '귀' — 마이크로 들은 말을 글로 바꿔 넘겨 줌.
// 어떤 음성 인식을 쓸지는 stt 제공자(providers/stt-*.js)가 정함.
//
//  stt 제공자 약속:
//    provider.start({ onPartial, onFinal, onEnd, onError }) → void | Promise
//        onPartial(text)  말하는 중의 임시 글
//        onFinal(text)    한 마디가 확정됨
//        onEnd()          듣기가 끝남(스스로 끝났든 stop으로 끝났든 한 번)
//        onError({ code, message })  code: mic-denied | mic-unavailable | network | stt-failed
//    provider.stop()          듣기를 끝냄(지금까지 들은 말은 확정해서 넘겨도 됨)
//    provider.abort?.()       듣기를 끝내고 듣던 말은 버림(없으면 stop을 대신 씀)
//    provider.isAvailable?.() → boolean
//
//  듣는 방식(mode)
//    "continuous" 켜 둔 동안 계속 들음. 삐오가 생각하거나 말하는 동안은 잠깐 멈췄다가 다시 들음
//    "once"       한 마디만 듣고 끝남(버튼을 눌러 말하는 방식)

export function createListener({ stt, emit, onUtterance, releaseDelay = 0 }) {
  let provider = stt || null;
  let enabled = false;       // 마이크 기능을 켜 두었는지
  let mode = "continuous";
  let held = false;          // 삐오가 말하는 중이라 잠깐 멈춰 둔 상태
  let active = false;        // 지금 실제로 듣는 중인지
  let restartTimer = 0;
  let generation=0,emptyEnds=0,releaseTimer=0,releasePending=false;
  let fatal = false;         // 권한 거부처럼 다시 시도해도 안 되는 오류가 났는지

  function setActive(next) {
    if (active === next) return;
    active = next;
    emit("listening", { active });
  }

  function begin() {
    clearTimeout(restartTimer);
    if (!provider || !enabled || held || releasePending || active || fatal) return;
    const token=++generation;
    setActive(true);
    let heard = false;
    try {
      const started = provider.start({
        onPartial: (text) => { if (token===generation&&text&&!held&&enabled) emit("transcript", { text, final: false }); },
        onFinal: (text) => {
          const said = String(text || "").trim();
          if (token!==generation||heard||!said || held || !enabled) return;
          heard = true;emptyEnds=0;
          emit("transcript", { text: said, final: true });
          if (mode === "once") enabled = false;
          onUtterance(said);
        },
        onEnd: () => {
          if(token!==generation)return;
          releasePending=true;
          setActive(false);
          if (mode === "once" && !heard) enabled = false;
          // 계속 듣기: 말이 없어 끝났으면 잠깐 뒤 다시 들음
          if (enabled && !held && !fatal) restartTimer = setTimeout(()=>{releasePending=false;begin();},heard?500:Math.min(8000,500*2**Math.min(4,emptyEnds++)));else releasePending=false;
        },
        onError: (err) => {
          if(token!==generation)return;
          const code = (err && err.code) || "stt-failed";
          if (code === "mic-denied" || code === "mic-unavailable") { fatal = true; enabled = false; }
          emit("error", { code, message: (err && err.message) || "음성 인식 오류", detail: err });
        }
      });
      if (started && typeof started.catch === "function") started.catch(err=>fail(token,err));
    } catch (err) { fail(token,err); }
  }

  function fail(token,err){
    if(token!==generation)return;
    const code=err?.code||"stt-failed";
    if(["mic-denied","mic-unavailable"].includes(code)){fatal=true;enabled=false;}
    // Set a restart barrier before emitting listening=false: refreshPhase can re-enter release().
    releasePending=true;
    setActive(false);
    emit("error",{code,message:err?.message||"마이크를 시작하지 못함"});
    if(!fatal&&enabled&&!held){
      clearTimeout(releaseTimer);
      releaseTimer=setTimeout(()=>{releasePending=false;begin();},Math.min(8000,500*2**Math.min(4,emptyEnds++)));
    }else releasePending=false;
  }

  function halt() {
    clearTimeout(restartTimer);
    clearTimeout(releaseTimer);releasePending=false;
    generation++;
    if (!active || !provider) return;
    // 듣던 말은 버림(삐오 자신의 목소리나 끊긴 말이 질문으로 들어오지 않게). abort가 없으면 stop을 씀
    try { (provider.abort || provider.stop).call(provider); } catch (e) { /* already stopped */ }
    setActive(false);
  }

  return {
    setProvider(next) { halt(); provider = next || null; fatal = false; },
    get available() { return !!provider && (provider.isAvailable ? !!provider.isAvailable() : true); },
    get enabled() { return enabled; },
    get active() { return active; },
    get mode() { return mode; },

    /** 마이크 켜기. 브라우저 규칙상 처음에는 사용자의 클릭·키 입력 안에서 불러야 함 */
    enable(options = {}) {
      if (!this.available) {
        emit("error", { code: "mic-unavailable", message: "이 브라우저에서는 음성 인식을 쓸 수 없음" });
        return false;
      }
      mode = options.mode === "once" ? "once" : "continuous";
      fatal = false;
      enabled = true;
      begin();
      return true;
    },
    disable() { enabled = false; halt(); },

    /** 삐오가 생각하거나 말하는 동안 듣기를 멈춰 둠(자기 목소리를 듣지 않게) */
    hold() { held = true; halt(); },
    release() {
      const wasHeld=held;held=false;
      if(wasHeld&&releaseDelay>0){clearTimeout(releaseTimer);releasePending=true;releaseTimer=setTimeout(()=>{releasePending=false;begin();},releaseDelay);}
      else if(!releasePending)begin();
    }
  };
}
