import * as THREE from '../vendor/three/three.module.min.js';
import { createCharacter, createCharacters } from '../engine/world/characters.js';

export function characterFixture({ profile = 'homecraft:humanoid-v1', kind = 'avatar', splitArm = false } = {}) {
  const scene = new THREE.Scene(), root = new THREE.Group(), body = new THREE.Group();
  const head = new THREE.Group(), torso = new THREE.Group(), armR = new THREE.Group(), armL = new THREE.Group(), legR = new THREE.Group(), legL = new THREE.Group();
  scene.add(root); root.add(body); body.add(head, torso, armR, armL, legR, legL);
  head.position.y = 1.35; torso.position.y = 1.0125;
  armR.position.set(-0.3375, 1.2375, 0); armL.position.set(0.3375, 1.2375, 0);
  legR.position.set(-0.1125, 0.675, 0); legL.position.set(0.1125, 0.675, 0);
  const anchors = {
    body: { node: body }, torso: { node: torso }, head: { node: head },
    'head.top': { node: head, offset: [0, 0.455, 0], size: { width: 0.55, depth: 0.55 } },
    back: { node: torso, offset: [0, 0, -0.1125] },
    'arm.right': { node: armR }, 'arm.left': { node: armL },
    'leg.right': { node: legR }, 'leg.left': { node: legL },
    'hand.left.grip': { node: armL, offset: [0, -0.61875, 0] },
  };
  if (splitArm) {
    const forearm = new THREE.Group(); forearm.position.y = -0.3375; armR.add(forearm);
    anchors['arm.right.forearm'] = { node: forearm };
  }
  const character = createCharacter({ root, kind, profile, anchors, poses: { 'arm.left': { node: armL, axes: ['x', 'z'] } } });
  const service = createCharacters({ scene, player: character });
  const characters = service.scope({ own: cleanup => cleanup, stopped: () => false });
  return { scene, root, body, head, torso, armR, armL, legR, legL, character, characters, service };
}
