import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhotoSession } from '../engine/ui/photo-session.js';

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
  assert.deepEqual(session.getState(), { open: false, capturing: false, disposed: true });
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
