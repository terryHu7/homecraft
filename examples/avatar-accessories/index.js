import * as THREE from 'three';
import { wornSkin } from '@engine/traveller.js';

// Coordinates are in skin pixels (1.8 / 32 m per pixel), +Y up and +Z forward.
// Head parts use avatar.head (origin at the neck; head spans ±4 X/Z, 0–8 Y).
// Body parts use avatar.body (origin at the feet; torso spans ±4 X, 12–24 Y, ±2 Z).
// Box row: [color, x, y, z, w, h, d, pitch = 0, roll = 0] (radians).
const PX = 1.8 / 32;
const COLORS = { cream: 0xfff5e2, red: 0xeb2135, crimson: 0xba142d, gold: 0xffbd4c };

// Reference 3D wearable: a Santa hat and scarf attached to head and body joints.
const PARTS = [
  {
    joint: 'head',
    boxes: [
      [COLORS.cream, 0, 6.65, 0, 9.96, 2.19, 9.96],
      [COLORS.red, 0.11, 8.28, -0.18, 8.87, 2.49, 8.8, -0.105, -0.055],
    ],
  },
  {
    joint: 'head',
    pivot: [0, 8.44, 0],
    motion: 'hatTail',
    boxes: [
      [COLORS.red, 0.82, 1.4, -0.8, 6.72, 3.27, 6.38, -0.23, -0.22],
      [COLORS.crimson, 2.51, 2.9, -1.87, 4.44, 2.83, 4.44, -0.49, -0.48],
      [COLORS.red, 4.32, 2.9, -2.74, 3.08, 2.36, 2.9, -0.78, -0.65],
      [COLORS.cream, 6.2, 1.32, -3.52, 2.63, 2.63, 2.63],
      [COLORS.cream, 6.2, 1.32, -3.52, 3.02, 1.83, 2.04],
      [COLORS.cream, 6.2, 1.32, -3.52, 1.96, 3.06, 2.03],
    ],
  },
  {
    joint: 'body',
    boxes: [
      [COLORS.crimson, 0, 23.09, 0, 9.03, 2.13, 5.55],
      [COLORS.red, 0, 23.5, 0.34, 9.24, 1.39, 5.39],
      [COLORS.red, -2.58, 22.51, 2.93, 2.49, 2.22, 1.49, 0, -0.13],
    ],
  },
  {
    joint: 'body',
    pivot: [-2.51, 22.22, 2.83],
    rot: [0, 0, -0.1],
    motion: 'scarfTail',
    boxes: [
      [COLORS.crimson, 0, -2.51, 0, 2.28, 5.32, 0.98],
      [COLORS.gold, 0, -3.84, 0.04, 2.31, 0.52, 1.0],
      [COLORS.cream, 0, -4.64, 0.04, 2.31, 0.39, 1.0],
      [-0.85, 0, 0.85].map(x => [COLORS.red, x, -5.51, 0, 0.46, 0.94, 0.75]),
    ].flatMap(row => (Array.isArray(row[0]) ? row : [row])),
  },
];

export async function setup({ avatar, world, signal }) {
  if ((await wornSkin()).carried || signal.aborted) return;

  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshLambertMaterial();
  const box = new THREE.Object3D();
  const tint = new THREE.Color();
  const meshes = [];
  const animated = [];

  for (const part of PARTS) {
    const mesh = new THREE.InstancedMesh(geometry, material, part.boxes.length);
    mesh.name = `accessory-${part.motion || part.joint}`;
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
        } else if (item.kind === 'scarfTail') {
          item.mesh.rotation.x += (-0.52 * speed - item.mesh.rotation.x) * step * 8;
        }
      }
    },
  };
}
