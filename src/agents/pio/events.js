// 아주 작은 이벤트 전달기. pio.on("subtitle", fn) 처럼 씀
export function createEmitter() {
  const map = new Map();
  return {
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => this.off(type, fn);          // 돌려받은 함수를 부르면 구독 해제
    },
    off(type, fn) {
      const set = map.get(type);
      if (set) set.delete(fn);
    },
    emit(type, detail) {
      const set = map.get(type);
      if (!set) return;
      [...set].forEach((fn) => {
        try { fn(detail); } catch (e) { console.error(`[pio] "${type}" 처리 중 오류`, e); }
      });
    },
    clear() { map.clear(); }
  };
}
