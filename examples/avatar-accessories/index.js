import * as THREE from 'three';
import { wornSkin } from '@engine/traveller.js';

// Coordinates are in skin pixels (1.8 / 32 m per pixel), +Y up and +Z forward.
// Head parts use avatar.head (origin at the neck; head spans ±4 X/Z, 0–8 Y).
// Body parts use avatar.body (origin at the feet; torso spans ±4 X, 12–24 Y, ±2 Z).
// Box row: [color, x, y, z, w, h, d, pitch = 0, roll = 0] (radians).
const PX = 1.8 / 32;

const HAIR = { base: 0x3b2a20, hi: 0x4f392b, dark: 0x2c1f18, tie: 0xd94b54, tieHi: 0xf2797e };
const WINTER = { cream: 0xfff5e2, red: 0xeb2135, crimson: 0xba142d, gold: 0xffbd4c };

const PRESETS = {
  'short-hair': [
    {
      joint: 'head',
      boxes: [
        // Rounded two-tier crown with subtle asymmetric top volume
        [HAIR.base, 0, 7.6, -0.1, 8.8, 1.8, 8.8],
        [HAIR.hi, -0.4, 8.55, 0.2, 6.6, 1.1, 6.9, -0.04, 0.06],
        [HAIR.base, 1.3, 8.65, -0.9, 4.4, 1.2, 5.2, 0.08, -0.08],
        // Layered side-parted fringe (kept at y >= 4.7 over the eyes)
        [HAIR.hi, -1.7, 7.2, 4.2, 4.8, 1.8, 1.4, -0.06, 0.12],
        [HAIR.base, 0.4, 6.7, 4.4, 2.8, 1.5, 1.2, 0.02, 0.22],
        [HAIR.base, -3.1, 5.7, 4.2, 2.0, 2.0, 1.2, -0.05, 0.16],
        [HAIR.dark, 2.9, 6.3, 4.1, 2.5, 2.1, 1.4, 0, -0.18],
        // Flush temples and tapered sideburns
        [HAIR.base, -4.1, 6.0, 0.0, 1.2, 3.8, 7.8],
        [HAIR.base, 4.1, 6.0, 0.0, 1.2, 3.8, 7.8],
        [HAIR.dark, -4.1, 3.9, 2.3, 1.1, 2.1, 2.2],
        [HAIR.dark, 4.1, 3.9, 2.3, 1.1, 2.1, 2.2],
        // Layered back stepping smoothly down to the nape
        [HAIR.base, 0, 5.8, -4.1, 8.8, 3.6, 1.4, 0.04],
        [HAIR.hi, -1.6, 6.2, -4.3, 3.6, 2.2, 1.1, 0.05, 0.08],
        [HAIR.dark, 0, 3.5, -4.0, 7.8, 2.0, 1.2, 0.06],
        [HAIR.dark, 0, 2.1, -3.9, 5.8, 1.4, 1.0, 0.08],
      ],
    },
  ],
  ponytail: [
    {
      joint: 'head',
      boxes: [
        // Sleek pulled-back crown, airy curtain bangs, soft face-framing locks, and high scrunchie
        [HAIR.base, 0, 7.65, -0.15, 8.8, 1.7, 8.7],
        [HAIR.hi, 0, 8.55, 0.0, 6.6, 0.9, 6.8],
        [HAIR.hi, -2.25, 6.9, 4.2, 3.3, 1.5, 1.1, -0.04, 0.22],
        [HAIR.base, 2.25, 6.9, 4.2, 3.3, 1.5, 1.1, -0.04, -0.22],
        [HAIR.base, -3.5, 5.7, 4.0, 1.5, 1.7, 1.1, -0.05, 0.16],
        [HAIR.base, 3.5, 5.7, 4.0, 1.5, 1.7, 1.1, -0.05, -0.16],
        [HAIR.base, -4.1, 6.0, 0.1, 1.2, 3.6, 7.8],
        [HAIR.base, 4.1, 6.0, 0.1, 1.2, 3.6, 7.8],
        [HAIR.base, -4.2, 4.0, 2.9, 1.0, 2.6, 1.5, -0.06, 0.04],
        [HAIR.base, 4.2, 4.0, 2.9, 1.0, 2.6, 1.5, -0.06, -0.04],
        [HAIR.hi, -4.15, 2.0, 3.2, 0.85, 2.0, 1.1, -0.08, 0.06],
        [HAIR.hi, 4.15, 2.0, 3.2, 0.85, 2.0, 1.1, -0.08, -0.06],
        [HAIR.base, 0, 5.8, -4.1, 8.8, 3.8, 1.4],
        [HAIR.dark, 0, 3.1, -4.0, 7.4, 2.0, 1.1],
        [HAIR.tie, 0, 7.3, -5.0, 3.1, 1.8, 1.5],
        [HAIR.tieHi, 0, 7.5, -5.1, 2.4, 1.0, 1.6],
      ],
    },
    {
      joint: 'head',
      pivot: [0, 7.3, -5.0],
      motion: 'ponytail',
      boxes: [
        // High arched cascading ponytail tapering clear of the back
        [HAIR.base, 0, 0.7, -1.2, 2.7, 2.0, 2.3, 0.45],
        [HAIR.hi, 0, -0.3, -2.4, 3.4, 2.8, 2.5, 0.28],
        [HAIR.base, -1.1, -1.0, -2.4, 1.3, 2.6, 1.9, 0.24, 0.14],
        [HAIR.base, 1.1, -1.0, -2.4, 1.3, 2.6, 1.9, 0.24, -0.14],
        [HAIR.hi, 0, -2.6, -3.0, 2.9, 3.0, 2.2, 0.12],
        [HAIR.base, 0, -4.8, -3.2, 2.2, 2.6, 1.7, 0.04],
        [HAIR.dark, 0, -6.6, -3.1, 1.4, 1.8, 1.2],
      ],
    },
  ],
  winter: [
    {
      joint: 'head',
      boxes: [
        [WINTER.cream, 0, 6.65, 0, 9.96, 2.19, 9.96],
        [WINTER.red, 0.11, 8.28, -0.18, 8.87, 2.49, 8.8, -0.105, -0.055],
      ],
    },
    {
      joint: 'head',
      pivot: [0, 8.44, 0],
      motion: 'hatTail',
      boxes: [
        [WINTER.red, 0.82, 1.4, -0.8, 6.72, 3.27, 6.38, -0.23, -0.22],
        [WINTER.crimson, 2.51, 2.9, -1.87, 4.44, 2.83, 4.44, -0.49, -0.48],
        [WINTER.red, 4.32, 2.9, -2.74, 3.08, 2.36, 2.9, -0.78, -0.65],
        [WINTER.cream, 6.2, 1.32, -3.52, 2.63, 2.63, 2.63],
        [WINTER.cream, 6.2, 1.32, -3.52, 3.02, 1.83, 2.04],
        [WINTER.cream, 6.2, 1.32, -3.52, 1.96, 3.06, 2.03],
      ],
    },
    {
      joint: 'body',
      boxes: [
        [WINTER.crimson, 0, 23.09, 0, 9.03, 2.13, 5.55],
        [WINTER.red, 0, 23.5, 0.34, 9.24, 1.39, 5.39],
        [WINTER.red, -2.58, 22.51, 2.93, 2.49, 2.22, 1.49, 0, -0.13],
      ],
    },
    {
      joint: 'body',
      pivot: [-2.51, 22.22, 2.83],
      rot: [0, 0, -0.1],
      motion: 'scarfTail',
      boxes: [
        [WINTER.crimson, 0, -2.51, 0, 2.28, 5.32, 0.98],
        [WINTER.gold, 0, -3.84, 0.04, 2.31, 0.52, 1.0],
        [WINTER.cream, 0, -4.64, 0.04, 2.31, 0.39, 1.0],
        [-0.85, 0, 0.85].map(x => [WINTER.red, x, -5.51, 0, 0.46, 0.94, 0.75]),
      ].flatMap(row => (Array.isArray(row[0]) ? row : [row])),
    },
  ],
};

export async function setup({ avatar, world, signal }, { style = 'short-hair' } = {}) {
  const parts = PRESETS[style];
  if (!Array.isArray(parts)) throw Error(`Unknown avatar accessory: ${style}`);
  if ((await wornSkin()).carried || signal.aborted) return;

  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshLambertMaterial();
  const box = new THREE.Object3D();
  const tint = new THREE.Color();
  const meshes = [];
  const animated = [];

  for (const part of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, part.boxes.length);
    mesh.name = `${style}-${part.motion || part.joint}`;
    mesh.scale.setScalar(PX);
    mesh.receiveShadow = true;
    part.boxes.forEach(([color, x, y, z, w, h, d, pitch = 0, roll = 0], i) => {
      box.position.set(x, y, z);
      box.scale.set(w, h, d);
      box.rotation.set(pitch, 0, roll);
      box.updateMatrix();
      mesh.setMatrixAt(i, box.matrix);
      mesh.setColorAt(i, tint.setHex(color));
    });
    if (part.pivot) mesh.position.set(part.pivot[0] * PX, part.pivot[1] * PX, part.pivot[2] * PX);
    if (part.rot) mesh.rotation.set(part.rot[0], part.rot[1], part.rot[2]);
    avatar[part.joint].add(mesh);
    meshes.push(mesh);
    if (part.motion) animated.push({ mesh, kind: part.motion, rx: 0, rz: 0, vx: 0, vz: 0 });
  }
  for (const mesh of meshes) world?.lighting?.apply(mesh);

  const dispose = () => {
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    geometry.dispose();
    material.dispose();
  };

  if (!animated.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return dispose;

  let prevX = avatar.root.position.x, prevZ = avatar.root.position.z, time = 0;
  return {
    dispose,
    update(dt) {
      const dx = avatar.root.position.x - prevX, dz = avatar.root.position.z - prevZ;
      prevX = avatar.root.position.x;
      prevZ = avatar.root.position.z;
      if (!avatar.root.visible || dt <= 0) return;
      const dist = Math.hypot(dx, dz);
      const speed = dist > 1.5 ? 0 : Math.min(1, dist / dt * 0.23);
      const step = Math.min(dt, 0.04);
      time += step;

      for (const item of animated) {
        if (item.kind === 'hatTail') {
          item.vx += ((0.041 * Math.sin(2.3 * time) + speed * 0.38 * Math.sin(10 * time) - item.rx) * 65 - 8 * item.vx) * step;
          item.vz += ((0.04 * Math.sin(2 * time) + speed * 0.32 * Math.cos(9 * time) - item.rz) * 61 - 8 * item.vz) * step;
          item.rx += item.vx * step;
          item.rz += item.vz * step;
          item.mesh.rotation.set(item.rx, 0, item.rz);
        } else if (item.kind === 'ponytail') {
          const targetX = speed * 0.24 + 0.03 * Math.sin(2.1 * time) + speed * 0.14 * Math.sin(10 * time);
          const targetZ = 0.028 * Math.sin(1.7 * time) + speed * 0.22 * Math.cos(5 * time);
          item.vx += ((targetX - item.rx) * 58 - 7.5 * item.vx) * step;
          item.vz += ((targetZ - item.rz) * 54 - 7.5 * item.vz) * step;
          item.rx += item.vx * step;
          item.rz += item.vz * step;
          item.mesh.rotation.set(item.rx, 0, item.rz);
        } else if (item.kind === 'scarfTail') {
          item.mesh.rotation.x += (-0.52 * speed - item.mesh.rotation.x) * step * 8;
        }
      }
    },
  };
}
