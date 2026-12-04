import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhotoSession } from '../engine/ui/photo-session.js';
import { createPhotoFrames } from '../engine/ui/photo-frames.js';

test('photo sessions validate subscriptions and close/dispose idempotently', () => {
  const session = createPhotoSession(), events = [];
  for (const event of ['open', 'close', 'dispose']) session.on(event, state => events.push([event, state]));
  assert.throws(() => session.on('unknown', () => {}), TypeError);
  assert.throws(() => session.on('open', null), TypeError);
  assert.equal(session.open(), true);
  assert.equal(session.open(), false);
  session.close(); session.close(); session.open(); session.dispose(); session.dispose();
  assert.deepEqual(events.map(([event]) => event), ['open', 'close', 'open', 'close', 'dispose']);
  assert.equal(session.open(), false);
  assert.deepEqual(session.getState(), { open: false, capturing: false, disposed: true, cameraOwned: false });
});

test('photo capture serializes work and always emits a matching completion', async () => {
  const session = createPhotoSession(), events = [];
  session.on('captureStart', state => events.push(['start', state.capturing]));
  session.on('captureEnd', state => events.push([state.status, state.capturing]));
  await assert.rejects(session.capture(() => 1), { name: 'InvalidStateError' });
  session.open();
  let finish;
  const first = session.capture(() => new Promise(resolve => { finish = resolve; }));
  await assert.rejects(session.capture(() => 2), { name: 'InvalidStateError' });
  finish('image');
  assert.equal(await first, 'image');
  await assert.rejects(session.capture(() => { throw Error('render failed'); }), /render failed/);
  assert.equal(await session.capture(() => 'retry'), 'retry');
  assert.deepEqual(events, [['start', true], ['completed', false], ['start', true], ['failed', false], ['start', true], ['completed', false]]);
});

test('close, disposal and caller or plugin cancellation abort pending capture exactly once', async () => {
  for (const mode of ['close', 'dispose', 'signal', 'ownerSignal']) {
    const session = createPhotoSession(), controller = new AbortController(), events = [];
    let finish, captureSignal;
    session.open();
    session.on('captureEnd', state => events.push(state.status));
    const capture = session.capture(signal => {
      captureSignal = signal;
      return new Promise(resolve => { finish = resolve; });
    }, { [mode]: controller.signal });
    await Promise.resolve();
    const rejection = assert.rejects(capture, { name: 'AbortError' });
    if (mode === 'close' || mode === 'dispose') session[mode]();
    else controller.abort();
    await rejection;
    assert.equal(captureSignal.aborted, true);
    assert.equal(session.getState().capturing, false);
    finish('late image');
    await Promise.resolve(); await Promise.resolve();
    assert.deepEqual(events, ['cancelled']);
    if (mode !== 'dispose') {
      session.open();
      assert.equal(await session.capture(() => 'new image'), 'new image');
    }
    session.dispose();
  }
});

test('capture start listeners may cancel before rendering and failures do not break other listeners', async context => {
  context.mock.method(console, 'warn', () => {});
  const session = createPhotoSession(), events = [];
  const off = session.on('captureStart', () => { throw Error('listener failed'); });
  session.on('captureStart', () => session.close());
  session.on('captureStart', () => assert.fail('cancelled capture restarted UI'));
  session.on('captureEnd', state => events.push(state.status));
  session.open();
  let renders = 0;
  await assert.rejects(session.capture(() => renders++), { name: 'AbortError' });
  assert.equal(renders, 0);
  assert.deepEqual(events, ['cancelled']);
  off(); off();
});

test('close listeners cannot reopen a session during teardown', () => {
  const session = createPhotoSession();
  session.on('close', () => assert.equal(session.open(), false));
  session.open(); session.close();
  assert.equal(session.getState().open, false);
  assert.equal(session.open(), true);
  session.dispose();
});

test('frame registries are instance-owned, disposable and isolate failing subscribers', context => {
  context.mock.method(console, 'warn', () => {});
  const first = createPhotoFrames(), second = createPhotoFrames();
  let changes = 0;
  first.onChange(() => { throw Error('subscriber failed'); });
  first.onChange(() => changes++);
  const descriptor = { id: 'test:frame', label: { zh: 'Test', en: 'Test' }, draw() {} };
  const off = first.register(descriptor);
  second.register(descriptor);
  assert.equal(changes, 1);
  assert.throws(() => first.register(descriptor), /already registered/);
  first.dispose(); first.dispose(); off();
  assert.equal(changes, 2);
  assert.equal(first.list().length, 0);
  assert.equal(second.list().length, 1);
  assert.throws(() => first.register(descriptor), /disposed/);
  second.dispose();
});


test('camera ownership is exclusive and releases on close, disposal or manual replacement', () => {
  const session = createPhotoSession();
  let restores = 0;
  assert.equal(session.acquireCamera(() => restores++), null);
  session.open();
  const release = session.acquireCamera(() => restores++);
  assert.equal(session.getState().cameraOwned, true);
  assert.equal(session.acquireCamera(() => restores++), null);
  release(); release();
  assert.equal(restores, 1);
  const stale = session.acquireCamera(() => restores++);
  session.releaseCamera();
  const current = session.acquireCamera(() => restores++);
  stale();
  assert.equal(session.getState().cameraOwned, true);
  session.close(); current();
  assert.equal(restores, 3);
  session.open(); session.acquireCamera(() => restores++);
  session.dispose();
  assert.equal(restores, 4);
});
