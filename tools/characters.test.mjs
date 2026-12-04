import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { createCharacter, createCharacters } from '../engine/world/characters.js';
import { createWearables } from '../engine/world/wearables.js';
import { loadPlugins } from '../engine/plugins.js';
import { characterFixture } from './character-fixture.mjs';

test('named anchors follow translated, rotated and scaled characters without geometry inspection', () => {
  const fixture = characterFixture(), matrix = new THREE.Matrix4();
  const anchor = fixture.character.getAnchor('hand.left.grip');
  fixture.root.position.set(2, 3, -1); fixture.root.rotation.y = 0.7; fixture.root.scale.set(1.2, 0.8, 1.1);
  fixture.armL.rotation.x = -0.9;
  assert.equal(anchor.readMatrix(matrix), true);
  const expected = new THREE.Vector3(0, -0.61875, 0).applyMatrix4(fixture.armL.matrixWorld);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(expected) < 1e-9);
  assert.equal(fixture.character.getAnchor('unknown'), null);
  assert.equal(fixture.character.getAnchor('head.top').size.width, 0.55);
  fixture.body.visible = false; assert.equal(anchor.readMatrix(matrix), false);
  fixture.body.visible = true; fixture.root.removeFromParent(); assert.equal(anchor.isVisible(), false);
  fixture.scene.add(fixture.root); fixture.armL.removeFromParent(); assert.equal(anchor.isVisible(), false);
});

test('explicit instanced anchors follow pet transforms and remove primitive scale', () => {
  const scene = new THREE.Scene(), root = new THREE.Group(); scene.add(root);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1); root.add(mesh);
  const dimensions = [0.3, 0.2, 0.4], transform = new THREE.Matrix4().makeRotationY(0.5).scale(new THREE.Vector3(...dimensions)).setPosition(1, 2, 3);
  mesh.setMatrixAt(0, transform); root.position.set(3, 0, 2);
  const character = createCharacter({ root, anchors: { 'head.top': { node: mesh, instance: 0, dimensions, offset: [0, 0.1, 0], size: { width: 0.4, depth: 0.5 } } } });
  const matrix = new THREE.Matrix4(); assert.equal(character.getAnchor('head.top').readMatrix(matrix), true);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(new THREE.Vector3(4, 2.1, 5)) < 1e-6);
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixColumn(matrix, 0).length() - 1) < 1e-6);
  mesh.count = 0; assert.equal(character.getAnchor('head.top').readMatrix(matrix), false);
  character.dispose(); mesh.geometry.dispose(); mesh.material.dispose();
});

test('adapters reject invalid anchors, foreign nodes and malformed pose channels', () => {
  const root = new THREE.Group();
  assert.throws(() => createCharacter({ root, anchors: { head: { node: new THREE.Group() } } }), /anchor/);
  assert.throws(() => createCharacter({ root, anchors: { head: { node: root, offset: [NaN, 0, 0] } } }), /anchor/);
  assert.throws(() => createCharacter({ root, poses: { arm: { node: root, axes: ['invalid'] } } }), /pose/);
  createCharacter({ root }); assert.throws(() => createCharacter({ root }), /unregistered/);
});

test('slot leases arbitrate deterministically and restore current world choices after preview', () => {
  const wearables = createWearables();
  const original = wearables.equip({ id: 'world:first', slots: ['clothing'] });
  const hat = wearables.equip({ id: 'hat', slots: ['hat'] });
  const preview = wearables.equip({ id: 'photo', slots: ['clothing', 'hat'], priority: 100 });
  assert.equal(original.active, false); assert.equal(hat.active, false); assert.equal(preview.active, true);
  const updated = wearables.equip({ id: 'world:updated', slots: ['clothing'] });
  original.release(); preview.release();
  assert.equal(updated.active, true); assert.equal(hat.active, true);
  const other = wearables.equip({ id: 'newer', slots: ['hat'] });
  assert.equal(other.active, true); assert.equal(hat.active, false);
  hat.release(); assert.equal(other.active, true); wearables.dispose();
  assert.equal(other.active, false); assert.equal(updated.released, true);
});

test('multi-slot conflicts are atomic and cleanup stays idempotent even when it throws', context => {
  context.mock.method(console, 'warn', () => {});
  const wearables = createWearables(); let cleaned = 0;
  const coat = wearables.equip({ id: 'coat', slots: ['clothing'] });
  const suit = wearables.equip({ id: 'suit', slots: ['hat', 'clothing'], priority: 1, dispose() { cleaned++; throw Error('cleanup'); } });
  const hat = wearables.equip({ id: 'hat', slots: ['hat'], priority: 2 });
  assert.equal(suit.active, false); assert.equal(coat.active, true); assert.equal(hat.active, true);
  wearables.dispose(); wearables.dispose(); suit.release(); assert.equal(cleaned, 1);
  assert.deepEqual(wearables.getState(), { disposed: true, entries: [] });
  assert.throws(() => wearables.equip({ id: 'late', slots: ['hat'] }), /disposed/);
});

test('wearables validate input without reserving slots', () => {
  const wearables = createWearables();
  for (const spec of [{}, { id: 'x', slots: [] }, { id: 'x', slots: ['hat', 'hat'] }, { id: 'x', slots: ['hat'], priority: NaN }, { id: 'x', slots: ['hat'], dispose: true }]) assert.throws(() => wearables.equip(spec));
  assert.equal(wearables.getState().entries.length, 0);
});

test('exclusive pose leases preserve newer animation and restore only their own angles', () => {
  const { character, armL } = characterFixture();
  armL.rotation.set(0.2, 0.3, 0.4);
  const pose = character.acquirePose('arm.left');
  assert.equal(character.acquirePose('arm.left'), null);
  assert.equal(character.acquirePose('missing'), null);
  assert.equal(pose.apply({ x: -0.85, z: -0.1 }), true);
  assert.throws(() => pose.apply({ x: NaN, z: 0 }), /finite/);
  armL.rotation.x = 0.7;
  pose.release(); pose.release();
  assert.equal(armL.rotation.x, 0.7); assert.equal(armL.rotation.z, 0.4); assert.equal(armL.rotation.y, 0.3);
  assert.equal(pose.apply({ x: 0, z: 0 }), false);
  const next = character.acquirePose('arm.left'); next.apply({ x: 1, z: 1 });
  armL.rotation.x = 0.9; next.apply({ x: 1, z: 1 }); next.reset();
  assert.equal(armL.rotation.x, 0.9); assert.equal(armL.rotation.z, 0.4);
  next.apply({ x: 1, z: 1 }); character.dispose();
  assert.equal(next.released, true); assert.equal(armL.rotation.x, 0.9);
  assert.equal(character.getAnchor('body'), null);
});

test('host automatically owns wearables and poses through stop, failure and late async setup', async context => {
  context.mock.method(console, 'warn', () => {});
  const fixture = characterFixture(); const hosts = []; let resolveSetup, disposed = 0;
  const loader = await loadPlugins(['good', 'failed', 'late'], { importModule: async href => ({ setup(host) {
    hosts.push(host);
    host.characters.player.wearables.equip({ id: host.id, slots: [host.id], dispose() { disposed++; } });
    if (href.includes('/failed/')) throw Error('setup');
    if (href.includes('/late/')) return new Promise(resolve => { resolveSetup = resolve; });
  } }) });
  const runtime = loader.createHost({ characters: fixture.service, ui: {}, actions: {} }); runtime.start();
  assert.equal(disposed, 1);
  const player = hosts[0].characters.player, anchor = player.getAnchor('body');
  const pose = player.acquirePose('arm.left'); pose.apply({ x: -1, z: 0.5 });
  const cleanupCount = loader.records[0].cleanup.size;
  const lease = player.wearables.equip({ id: 'temporary', slots: ['hat'] });
  lease.release(); assert.equal(loader.records[0].cleanup.size, cleanupCount);
  runtime.dispose(); resolveSetup(() => {}); await Promise.resolve(); await Promise.resolve();
  assert.equal(disposed, 3); assert.equal(pose.released, true); assert.equal(fixture.armL.rotation.x, 0);
  assert.equal(fixture.character.wearables.getState().entries.length, 0);
  assert.equal(anchor.isVisible(), false); assert.equal(hosts[0].characters.player, null);
  assert.throws(() => player.wearables.equip({ id: 'late', slots: ['hat'] }), /stopped/);
  assert.throws(() => hosts[2].characters.player.wearables.equip({}), TypeError);
});

test('registry discovers explicit adapters only and gates player anchors in first person', () => {
  const fixture = characterFixture(); let visible = false;
  const service = createCharacters({ scene: fixture.scene, player: fixture.character, isPlayerVisible: () => visible });
  const characters = service.scope({ own: cleanup => cleanup, stopped: () => false });
  fixture.scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
  assert.equal(characters.list().length, 1); assert.equal(characters.list()[0], characters.player);
  const anchor = characters.player.getAnchor('head.top'); assert.equal(anchor.isVisible(), false);
  visible = true; assert.equal(anchor.isVisible(), true);
  fixture.character.dispose(); assert.deepEqual(characters.list(), []); assert.equal(characters.player, null);
});

test('disposing a character removes its scoped cleanup registrations without stopping the plugin', async () => {
  const fixture = characterFixture(); let api;
  const loader = await loadPlugins(['owner'], { importModule: async () => ({ setup(host) { api = host.characters.player; } }) });
  const runtime = loader.createHost({ characters: fixture.service, ui: {}, actions: {} }); runtime.start();
  api.wearables.equip({ id: 'hat', slots: ['hat'] });
  api.acquirePose('arm.left').apply({ x: -0.8, z: 0.2 });
  assert.equal(loader.records[0].cleanup.size, 2);
  fixture.character.dispose();
  assert.equal(loader.records[0].cleanup.size, 0);
  assert.equal(runtime.status()[0].state, 'active');
  assert.equal(fixture.armL.rotation.x, 0);
  runtime.dispose();
});
