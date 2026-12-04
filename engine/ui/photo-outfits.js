export function createPhotoOutfits() {
  const providers = new Map(), listeners = new Set();
  let active = false, disposed = false, selected = 'original', clothing = true, hat = true;
  const validId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
  const entries = () => [...providers.values()].flatMap(provider => provider.outfits.map(outfit => ({ ...outfit, id: `${provider.id}:${outfit.id}` })));
  const notify = () => {
    for (const listener of [...listeners]) {
      try { listener(); }
      catch (error) { console.warn('Photo outfit listener failed:', error); }
    }
  };

  function restore(provider) {
    try { provider.apply(null); }
    catch (error) { console.warn(`Photo outfits ${provider.id} could not restore:`, error); }
  }

  function apply() {
    if (selected !== 'original' && !entries().some(entry => entry.id === selected)) selected = 'original';
    if (active) {
      for (const provider of providers.values()) {
        const outfit = provider.outfits.find(entry => `${provider.id}:${entry.id}` === selected);
        try { provider.apply({ outfit: outfit?.id || null, clothing: !!outfit && clothing, hat: !!outfit && hat }); }
        catch (error) {
          providers.delete(provider.id);
          restore(provider);
          console.warn(`Photo outfits ${provider.id} disabled:`, error);
          if (outfit) selected = 'original';
        }
      }
    }
    notify();
  }

  return {
    register(provider) {
      if (disposed) throw Error('Photo outfits disposed');
      if (!provider || !validId(provider.id) || typeof provider.apply !== 'function' || !Array.isArray(provider.outfits)
        || !provider.outfits.length || provider.outfits.length > 12
        || provider.outfits.some(outfit => !outfit || !validId(outfit.id) || typeof outfit.label?.zh !== 'string' || typeof outfit.label?.en !== 'string')
        || new Set(provider.outfits.map(outfit => outfit.id)).size !== provider.outfits.length) throw new TypeError('Invalid photo outfits');
      if (providers.has(provider.id)) throw new Error(`Photo outfits already registered: ${provider.id}`);
      const entry = { id: provider.id, apply: provider.apply, outfits: provider.outfits.map(outfit => ({ id: outfit.id, label: { ...outfit.label } })) };
      providers.set(entry.id, entry);
      apply();
      return () => {
        if (providers.get(entry.id) !== entry) return;
        providers.delete(entry.id);
        restore(entry);
        apply();
      };
    },
    open() { if (!disposed && !active) { active = true; apply(); } },
    close() {
      if (!active) return;
      active = false;
      for (const provider of providers.values()) restore(provider);
      notify();
    },
    select(id) {
      if (disposed) return false;
      if (id !== 'original' && !entries().some(entry => entry.id === id)) return false;
      selected = id; clothing = true; hat = true; apply(); return true;
    },
    setPart(part, enabled) {
      if (disposed) return false;
      if (part === 'clothing') clothing = !!enabled;
      else if (part === 'hat') hat = !!enabled;
      else return false;
      apply(); return true;
    },
    entries,
    getState: () => ({ active, selected, clothing, hat }),
    onChange(listener) {
      if (typeof listener !== 'function') throw new TypeError('Invalid photo outfit listener');
      if (disposed) return () => {};
      listeners.add(listener); return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      for (const provider of providers.values()) restore(provider);
      providers.clear(); selected = 'original'; notify(); listeners.clear();
    },
  };
}

export function createPhotoOutfitControls(container, outfits, translate, sound) {
  if (!container) return { refresh() {}, dispose() {} };
  const divider = document.createElement('div');
  divider.className = 'cascade-divider'; divider.setAttribute('aria-hidden', 'true');
  const column = document.createElement('div');
  column.className = 'scene-column photo-outfit-column';
  const header = document.createElement('span'); header.className = 'column-header';
  const list = document.createElement('div'); list.className = 'scene-list photo-outfit-list'; list.setAttribute('role', 'radiogroup');
  const parts = document.createElement('div'); parts.className = 'scene-list photo-outfit-parts';
  const hint = document.createElement('span'); hint.className = 'photo-outfit-hint';
  const choices = new Map(), toggles = new Map();
  function button() {
    const element = document.createElement('button'); element.type = 'button'; element.className = 'scene-pill';
    return element;
  }
  for (const part of ['clothing', 'hat']) {
    const toggle = button(); toggle.dataset.photoOutfitPart = part;
    toggle.addEventListener('click', () => { outfits.setPart(part, !outfits.getState()[part]); sound?.play('click'); });
    parts.append(toggle); toggles.set(part, toggle);
  }
  column.append(header, list, parts, hint); container.append(divider, column);

  function refresh() {
    const entries = outfits.entries(), state = outfits.getState();
    column.hidden = divider.hidden = entries.length === 0;
    header.textContent = translate('套装', 'Outfit');
    list.setAttribute('aria-label', header.textContent);
    hint.textContent = translate('仅拍照试穿', 'Photo only');
    const options = [{ id: 'original', label: { zh: '原皮肤', en: 'Original' } }, ...entries];
    for (const [id, element] of choices) if (!options.some(entry => entry.id === id)) { element.remove(); choices.delete(id); }
    for (const entry of options) {
      let element = choices.get(entry.id);
      if (!element) {
        element = button(); element.dataset.photoOutfit = entry.id; element.setAttribute('role', 'radio');
        element.addEventListener('click', () => { outfits.select(entry.id); sound?.play('click'); });
        choices.set(entry.id, element); list.append(element);
      }
      element.textContent = translate(entry.label.zh, entry.label.en);
      element.classList.toggle('on', entry.id === state.selected);
      element.setAttribute('aria-checked', String(entry.id === state.selected));
    }
    for (const [part, toggle] of toggles) {
      const enabled = state.selected !== 'original' && state[part];
      toggle.disabled = state.selected === 'original';
      toggle.classList.toggle('on', enabled); toggle.setAttribute('aria-pressed', String(enabled));
      toggle.textContent = part === 'clothing' ? translate('穿衣服', 'Clothes') : translate('戴帽子', 'Hat');
    }
  }
  const off = outfits.onChange(refresh); refresh();
  return { refresh, dispose() { off(); divider.remove(); column.remove(); } };
}
