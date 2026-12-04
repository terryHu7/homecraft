const EVENTS = new Set(['open', 'close', 'captureStart', 'captureEnd', 'dispose']);
const abortError = () => new DOMException('Photo capture cancelled', 'AbortError');

export function createPhotoSession() {
  const listeners = new Map();
  let opened = false, disposed = false, closing = false, operation = null, camera = null;
  const getState = () => ({ open: opened, capturing: !!operation, disposed, cameraOwned: !!camera });

  function emit(event, detail = {}) {
    const payload = Object.freeze({ ...getState(), ...detail });
    const current = operation;
    for (const listener of [...(listeners.get(event) || [])]) {
      if (event === 'captureStart' && operation !== current) break;
      if (event === 'open' && (!opened || disposed)) break;
      try { listener(payload); }
      catch (error) { console.warn(`Photo ${event} listener failed:`, error); }
    }
  }

  function releaseCamera() {
    camera?.();
  }

  function close() {
    if (!opened) return false;
    closing = true;
    opened = false;
    operation?.controller.abort(abortError());
    releaseCamera();
    emit('close');
    closing = false;
    return true;
  }

  return {
    getState,
    on(event, listener) {
      if (!EVENTS.has(event) || typeof listener !== 'function') throw new TypeError('Invalid photo event listener');
      if (disposed) return () => {};
      let entries = listeners.get(event);
      if (!entries) { entries = new Set(); listeners.set(event, entries); }
      entries.add(listener);
      return () => entries.delete(listener);
    },
    open() {
      if (disposed || opened || closing) return false;
      opened = true;
      emit('open');
      return true;
    },
    close,
    releaseCamera,
    acquireCamera(restore) {
      if (typeof restore !== 'function') throw new TypeError('Camera restore must be a function');
      if (!opened || disposed || operation || camera) return null;
      const release = () => {
        if (camera !== release) return;
        camera = null;
        try { restore(); }
        catch (error) { console.warn('Photo camera restore failed:', error); }
      };
      camera = release;
      return release;
    },
    capture(task, { signal, ownerSignal } = {}) {
      if (signal?.aborted || ownerSignal?.aborted) return Promise.reject(abortError());
      if (!opened || disposed || operation) return Promise.reject(new DOMException('Photo studio is closed or busy', 'InvalidStateError'));
      return new Promise((resolve, reject) => {
        const controller = new AbortController();
        const current = { controller };
        const signals = [...new Set([signal, ownerSignal].filter(Boolean))];
        let finished = false;
        const cancel = () => controller.abort(abortError());
        const finish = (status, value) => {
          if (finished) return;
          finished = true;
          for (const source of signals) source.removeEventListener('abort', cancel);
          if (operation === current) operation = null;
          emit('captureEnd', { status, ...(status === 'failed' ? { error: value } : {}) });
          if (status === 'completed') resolve(value);
          else reject(value);
        };
        operation = current;
        controller.signal.addEventListener('abort', () => finish('cancelled', abortError()), { once: true });
        for (const source of signals) source.addEventListener('abort', cancel, { once: true });
        emit('captureStart');
        Promise.resolve().then(() => {
          controller.signal.throwIfAborted();
          return task(controller.signal);
        }).then(value => finish('completed', value), error => finish(controller.signal.aborted ? 'cancelled' : 'failed', error));
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      close();
      emit('dispose');
      listeners.clear();
    },
  };
}
