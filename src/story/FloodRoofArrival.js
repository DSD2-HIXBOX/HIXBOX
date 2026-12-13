export function createFloodRoofArrival(exits, radius, onArrival) {
  let crossing = null;
  return function update(previous, foot) {
    if (!crossing && previous.z === foot.z) return;
    if (!crossing) {
      for (const exit of exits) {
        const { door, outward } = exit;
        if (door.progress <= 0 || Math.abs(foot.y - door.floor) > 0.25) continue;
        const plane = door.openingCenter.z;
        if ((previous.z - plane) * outward > 0 || (foot.z - plane) * outward <= 0) continue;
        const t = (plane - previous.z) / (foot.z - previous.z);
        const x = previous.x + t * (foot.x - previous.x);
        if (x < door.config.min[0] || x > door.config.max[0]) continue;
        crossing = exit;
        break;
      }
    }
    if (!crossing) return;
    const { door, outward, outerZ } = crossing;
    if (Math.abs(foot.y - door.floor) > 0.25 || (foot.z - door.openingCenter.z) * outward <= 0) {
      crossing = null;
    } else if ((foot.z - outerZ) * outward >= radius) {
      crossing = null;
      onArrival();
    }
  };
}
