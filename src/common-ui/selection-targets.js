// Story-owned policy. Targets are the same references returned by the existing
// interaction query. The registry has no knowledge of outcomes or story rules.
export function createSelectionTargets(outlines) {
  const defaults = new Map();
  let choices = new Map();
  const groups = new Map();

  function entries(targets) {
    return new Map(Array.from(targets, entry => [entry.target, entry]));
  }

  return {
    setDefaults(targets) { defaults.clear(); for (const [target, entry] of entries(targets)) defaults.set(target, entry); },
    setChoices(targets = []) { choices = entries(targets); },
    register(entry) { choices.set(entry.target, entry); },
    unregister(target) { choices.delete(target); },
    canInteract(target) {
      if (!target) return false;
      const entry = choices.get(target) ?? defaults.get(target);
      return (entry?.canInteract?.() ?? true) && (target.userData?.canInteract?.() ?? true);
    },
    update({ aimed, inRange, ms, enabled = true, preview = [] }) {
      const active = new Set();
      groups.clear();
      if (enabled) {
        for (const options of [defaults, choices]) {
          for (const [target, entry] of options) {
            if (entry.isSelectable?.() === false) active.delete(target);
            else active.add(target);
            groups.set(target, entry.group);
          }
        }
        for (const target of preview) active.add(target);
      }
      outlines.update(active, aimed, ms, inRange, groups);
    },
  };
}
