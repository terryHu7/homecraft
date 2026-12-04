import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhotoOutfits } from '../engine/ui/photo-outfits.js';


const descriptor = (id, apply = () => {}) => ({ id, outfits: [{ id: 'winter', label: { zh: '冬装', en: 'Winter' } }], apply });

test('photo outfits validate IDs, labels and duplicates without replacing providers', () => {
  const studio = createPhotoOutfits();
  const off = studio.register(descriptor('test'));
  assert.throws(() => studio.register(descriptor('test')), /already registered/);
  for (const provider of [null, descriptor('../bad'), { ...descriptor('bad'), apply: null }, { ...descriptor('bad'), outfits: [] },
    { ...descriptor('bad'), outfits: [{ id: 'winter', label: { zh: '冬装' } }] },
    { ...descriptor('bad'), outfits: [...descriptor('bad').outfits, ...descriptor('bad').outfits] }]) {
    assert.throws(() => studio.register(provider), TypeError);
  }
  assert.equal(studio.entries().length, 1);
  assert.equal(studio.select('missing:winter'), false);
  assert.equal(studio.setPart('skin', true), false);
  off(); off(); assert.equal(studio.entries().length, 0);
});

test('photo preview supports original, independent parts and close/reopen restoration', () => {
  const studio = createPhotoOutfits(), calls = [];
  studio.register(descriptor('test', selection => calls.push(selection)));
  assert.deepEqual(calls, []);
  studio.open(); studio.open();
  assert.deepEqual(calls.at(-1), { outfit: null, clothing: false, hat: false });
  studio.select('test:winter'); studio.setPart('hat', false);
  assert.deepEqual(calls.at(-1), { outfit: 'winter', clothing: true, hat: false });
  studio.setPart('clothing', false); studio.setPart('hat', true);
  assert.deepEqual(calls.at(-1), { outfit: 'winter', clothing: false, hat: true });
  studio.close(); assert.equal(calls.at(-1), null);
  const count = calls.length; studio.close(); assert.equal(calls.length, count);
  studio.open(); assert.deepEqual(calls.at(-1), { outfit: 'winter', clothing: false, hat: true });
  studio.select('original'); assert.deepEqual(calls.at(-1), { outfit: null, clothing: false, hat: false });
  studio.dispose(); assert.equal(calls.at(-1), null);
});

test('providers are isolated, unregister restores and selected removal falls back to Original', () => {
  const studio = createPhotoOutfits(), first = [], second = [];
  const off = studio.register(descriptor('first', selection => first.push(selection)));
  studio.open(); studio.select('first:winter');
  studio.register(descriptor('second', selection => second.push(selection)));
  assert.deepEqual(second.at(-1), { outfit: null, clothing: false, hat: false });
  studio.select('second:winter');
  assert.equal(first.at(-1).outfit, null);
  off(); assert.equal(first.at(-1), null);
  assert.equal(studio.getState().selected, 'second:winter');
  const third = studio.register(descriptor('third'));
  studio.select('third:winter'); third();
  assert.equal(studio.getState().selected, 'original');
  studio.dispose(); assert.equal(second.at(-1), null);
  assert.throws(() => studio.register(descriptor('late')), /disposed/);
  studio.open(); studio.dispose();
  assert.equal(studio.getState().active, false);
});

test('a failing optional outfit provider is cleaned up without breaking other choices', t => {
  t.mock.method(console, 'warn', () => {});
  const studio = createPhotoOutfits(), calls = [];
  studio.register(descriptor('good', selection => calls.push(selection)));
  let restored = false;
  studio.register(descriptor('bad', selection => { if (selection) throw Error('failed'); restored = true; }));
  assert.doesNotThrow(() => studio.open());
  assert.equal(restored, true); assert.equal(studio.entries().length, 1);
  assert.equal(studio.select('good:winter'), true); assert.equal(calls.at(-1).outfit, 'winter');
});
