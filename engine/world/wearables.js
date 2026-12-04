export function createWearables() {
  const entries = [];
  let disposed = false, sequence = 0;

  function reconcile() {
    const occupied = new Set();
    entries.sort((first, second) => second.priority - first.priority || second.order - first.order);
    for (const entry of entries) {
      entry.active = !entry.slots.some(slot => occupied.has(slot));
      if (entry.active) for (const slot of entry.slots) occupied.add(slot);
    }
  }

  function equip({ id, slots, priority = 0, dispose } = {}, onRelease) {
    if (disposed) throw Error('Wearables are disposed');
    if (typeof id !== 'string' || !id || id.length > 128) throw TypeError('Wearable requires an id');
    if (!Array.isArray(slots) || !slots.length || slots.some(slot => typeof slot !== 'string' || !/^[a-z][a-z0-9.-]*$/.test(slot)) || new Set(slots).size !== slots.length) throw TypeError('Wearable requires unique named slots');
    if (!Number.isFinite(priority)) throw TypeError('Wearable priority must be finite');
    if (dispose !== undefined && typeof dispose !== 'function') throw TypeError('Wearable dispose must be a function');
    if (onRelease !== undefined && typeof onRelease !== 'function') throw TypeError('Wearable release listener must be a function');
    const entry = { id, slots: [...slots], priority, order: ++sequence, active: false, released: false };
    const lease = Object.freeze({
      get active() { return entry.active && !entry.released; },
      get released() { return entry.released; },
      release() {
        if (entry.released) return;
        entry.released = true; entry.active = false;
        entries.splice(entries.indexOf(entry), 1);
        reconcile();
        try { dispose?.(); } finally { onRelease?.(); }
      },
    });
    entry.lease = lease;
    entries.push(entry); reconcile();
    return lease;
  }

  return {
    equip,
    getState: () => ({ disposed, entries: entries.map(entry => ({ id: entry.id, slots: [...entry.slots], priority: entry.priority, active: entry.active })) }),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of [...entries].reverse()) {
        try { entry.lease.release(); } catch (error) { console.warn('Wearable cleanup failed:', error); }
      }
    },
  };
}
