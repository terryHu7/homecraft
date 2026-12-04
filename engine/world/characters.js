import { createWearables } from './wearables.js';

const registry = new WeakMap();
let sequence = 0;

export function createCharacter({ root, profile = 'custom', kind = 'custom', anchors = {}, poses = {} } = {}) {
  if (!root?.isObject3D || registry.has(root)) throw TypeError('Character requires an unregistered Object3D root');
  const handles = new Map(), poseDefinitions = new Map(), poseLeases = new Map(), wearables = createWearables();
  let disposed = false;
  const belongs = node => {
    for (let parent = node; parent; parent = parent.parent) if (parent === root) return true;
    return false;
  };
  if (typeof profile !== 'string' || !profile || typeof kind !== 'string' || !kind) throw TypeError('Character requires a profile and kind');
  for (const [name, definition] of Object.entries(anchors)) {
    const { node, offset = [0, 0, 0], size = null, instance = null, dimensions = null } = definition;
    if (!/^[a-z][a-z0-9.-]*$/.test(name) || !node?.isObject3D || !belongs(node) || !Array.isArray(offset) || offset.length !== 3 || !offset.every(Number.isFinite)) throw TypeError(`Invalid character anchor: ${name}`);
    if (instance !== null && (!node.isInstancedMesh || !Number.isInteger(instance) || instance < 0 || instance >= node.count || !Array.isArray(dimensions) || dimensions.length !== 3 || !dimensions.every(value => Number.isFinite(value) && value > 0))) throw TypeError(`Invalid instance anchor: ${name}`);
    if (size && (!Number.isFinite(size.width) || size.width <= 0 || !Number.isFinite(size.depth) || size.depth <= 0)) throw TypeError(`Invalid anchor size: ${name}`);
    const local = root.matrixWorld.clone().makeTranslation(...offset);
    const scratch = root.matrixWorld.clone();
    const unscale = instance !== null ? root.matrixWorld.clone().makeScale(...dimensions.map(value => 1 / value)) : null;
    function connected() {
      let belongs = false;
      for (let parent = node; parent; parent = parent.parent) {
        if (parent === root) belongs = true;
        if (!parent.visible) return false;
        if (parent.isScene) return belongs;
      }
      return false;
    }
    handles.set(name, Object.freeze({
      name, size: size ? Object.freeze({ ...size }) : null,
      isVisible: () => !disposed && (instance === null || instance < node.count) && connected(),
      readMatrix(target) {
        if (disposed || !connected()) return false;
        node.updateWorldMatrix(true, false);
        target.copy(node.matrixWorld);
        if (instance !== null) {
          if (instance >= node.count) return false;
          node.getMatrixAt(instance, scratch);
          target.multiply(scratch).multiply(unscale);
        }
        target.multiply(local);
        return true;
      },
    }));
  }
  for (const [name, pose] of Object.entries(poses)) {
    if (!/^[a-z][a-z0-9.-]*$/.test(name) || !pose.node?.isObject3D || !belongs(pose.node) || !Array.isArray(pose.axes) || !pose.axes.length || pose.axes.some(axis => !['x', 'y', 'z'].includes(axis)) || new Set(pose.axes).size !== pose.axes.length) throw TypeError(`Invalid character pose: ${name}`);
    poseDefinitions.set(name, { node: pose.node, axes: [...pose.axes] });
  }
  const character = Object.freeze({
    id: `character-${++sequence}`, version: 1, root, profile, kind, wearables,
    get disposed() { return disposed; },
    getAnchor: name => disposed ? null : handles.get(name) || null,
    hasPose: name => !disposed && poseDefinitions.has(name),
    acquirePose(name, onRelease) {
      if (disposed) throw Error('Character is disposed');
      if (onRelease !== undefined && typeof onRelease !== 'function') throw TypeError('Pose release listener must be a function');
      const pose = poseDefinitions.get(name);
      if (!pose || poseLeases.has(name)) return null;
      const { node, axes } = pose;
      const saved = {}, applied = {};
      let posed = false, released = false;
      function reset() {
        if (!posed) return;
        for (const axis of axes) if (Math.abs(node.rotation[axis] - applied[axis]) < 1e-6) node.rotation[axis] = saved[axis];
        node.updateWorldMatrix(true, true); posed = false;
      }
      const lease = Object.freeze({
        get active() { return !released; },
        get released() { return released; },
        apply(values) {
          if (released) return false;
          for (const axis of axes) if (!Number.isFinite(values?.[axis])) throw TypeError('Pose values must be finite');
          for (const axis of axes) {
            if (!posed || Math.abs(node.rotation[axis] - applied[axis]) > 1e-6) saved[axis] = node.rotation[axis];
            node.rotation[axis] = applied[axis] = values[axis];
          }
          posed = true; node.updateWorldMatrix(true, true); return true;
        },
        reset,
        release() {
          if (released) return;
          released = true; poseLeases.delete(name);
          try { reset(); } finally { onRelease?.(); }
        },
      });
      poseLeases.set(name, lease); return lease;
    },
    dispose() {
      if (disposed) return;
      disposed = true; registry.delete(root); wearables.dispose();
      for (const lease of poseLeases.values()) lease.release();
      handles.clear();
    },
  });
  registry.set(root, character);
  return character;
}

export function createCharacters({ scene, player, isPlayerVisible = () => true }) {
  function list() {
    const found = [];
    scene.traverse(node => {
      const character = registry.get(node);
      if (character && !character.disposed) found.push(character);
    });
    return found;
  }
  function scope({ own, stopped }) {
    const scoped = new WeakMap();
    function wrap(character) {
      if (!character || character.disposed) return null;
      if (scoped.has(character)) return scoped.get(character);
      const anchors = new Map();
      const ownLease = acquire => {
        let release;
        const lease = acquire(() => release?.());
        if (!lease) return null;
        release = own(lease.release);
        return Object.freeze({
          get active() { return !stopped() && lease.active; },
          get released() { return lease.released; },
          ...(lease.apply ? { apply: values => !stopped() && lease.apply(values), reset: lease.reset } : {}),
          release,
        });
      };
      const handle = Object.freeze({
        id: character.id, profile: character.profile, kind: character === player ? 'player' : character.kind, root: character.root,
        hasPose: name => !stopped() && character.hasPose(name),
        getAnchor(name) {
          if (stopped()) return null;
          const anchor = character.getAnchor(name);
          if (!anchor) return null;
          if (!anchors.has(name)) anchors.set(name, Object.freeze({
            name: anchor.name, size: anchor.size,
            isVisible: () => !stopped() && (character !== player || isPlayerVisible()) && anchor.isVisible(),
            readMatrix: target => !stopped() && (character !== player || isPlayerVisible()) && anchor.readMatrix(target),
          }));
          return anchors.get(name);
        },
        wearables: Object.freeze({ equip(spec) {
          if (stopped()) throw Error('Plugin has stopped');
          return ownLease(onRelease => character.wearables.equip(spec, onRelease));
        } }),
        acquirePose(name) {
          if (stopped()) throw Error('Plugin has stopped');
          return ownLease(onRelease => character.acquirePose(name, onRelease));
        },
      });
      scoped.set(character, handle); return handle;
    }
    return Object.freeze({ version: 1, get player() { return stopped() ? null : wrap(player); }, list: () => stopped() ? [] : list().map(wrap) });
  }
  return { scope, list, player };
}
