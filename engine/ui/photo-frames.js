export function createPhotoFrames() {
  const frames = new Map(), listeners = new Set();
  let disposed = false;
  function notify() {
    for (const listener of [...listeners]) {
      try { listener(); }
      catch (error) { console.warn('Photo frame listener failed:', error); }
    }
  }
  function register(frame) {
    if (disposed) throw Error('Photo frames disposed');
    if (!frame || typeof frame.id !== 'string' || !/^[a-z][a-z0-9:-]{0,63}$/.test(frame.id)
      || ['mac', 'none'].includes(frame.id) || typeof frame.draw !== 'function'
      || typeof frame.label?.zh !== 'string' || typeof frame.label?.en !== 'string') throw new TypeError('Invalid photo frame');
    if (frames.has(frame.id)) throw new Error(`Photo frame already registered: ${frame.id}`);
    const entry = { id: frame.id, label: { ...frame.label }, draw: frame.draw, default: frame.default === true };
    frames.set(entry.id, entry);
    notify();
    return () => {
      if (frames.get(entry.id) !== entry) return;
      frames.delete(entry.id);
      notify();
    };
  }

  return {
    register,
    get: id => frames.get(id),
    list: () => [...frames.values()],
    onChange(listener) {
      if (typeof listener !== 'function') throw new TypeError('Invalid photo frame listener');
      if (disposed) return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      frames.clear(); notify(); listeners.clear();
    },
  };
}
