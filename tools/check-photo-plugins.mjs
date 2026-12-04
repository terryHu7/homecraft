import assert from 'node:assert/strict';
import { createReadStream, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const repo = resolve(fileURLToPath(new URL('../', import.meta.url)));
const output = resolve(repo, 'tools/.check/photo-plugins');
mkdirSync(output, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((request, response) => {
  try {
    let path = resolve(repo, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (path !== repo && !path.startsWith(repo + sep)) { response.writeHead(403).end(); return; }
    if (statSync(path).isDirectory()) path = resolve(path, 'index.html');
    response.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(path).on('error', () => response.destroy()).pipe(response);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/`;
const fixture = 'export default { setup: ' + function(host) {
  const ordinary = document.createElement('aside'), controls = document.createElement('aside'), events = [];
  ordinary.id = 'photo-plugin-ordinary'; controls.id = 'photo-plugin-controls';
  ordinary.textContent = 'Plugin HUD'; controls.textContent = 'Plugin photo controls';
  for (const [index, panel] of [ordinary, controls].entries()) {
    panel.style.cssText = `position:fixed;left:20px;top:${100 + index * 44}px;padding:8px;background:#173f34;color:white;pointer-events:none`;
    host.ui.mount(panel);
  }
  function sync(event, detail) {
    const state = host.photo.getState();
    ordinary.hidden = state.open || state.capturing || state.disposed;
    controls.hidden = !state.open || state.capturing || state.disposed;
    if (event) events.push({ event, ...state, status: detail.status, ordinaryHidden: ordinary.hidden, controlsHidden: controls.hidden });
  }
  for (const event of ['open', 'close', 'captureStart', 'captureEnd', 'dispose']) host.photo.on(event, state => sync(event, state));
  sync(); host.expose({ events, getState: host.photo.getState });
}.toString() + ' };';
const report = [];
let browser;
try {
  const options = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
  browser = await chromium.launch({ ...options, channel: 'chrome' }).catch(() => chromium.launch(options));
  for (const [name, path, lang, mobile] of [
    ['empty-desktop-zh', '', 'zh', false], ['empty-mobile-en', '', 'en', true],
    ['showcase-desktop-en', 'examples/terry-home/', 'en', false], ['showcase-mobile-zh', 'examples/terry-home/', 'zh', true],
  ]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**/*', route => route.abort());
    await page.route('**/home.config.js', route => {
      const source = readFileSync(resolve(repo, path, 'home.config.js'), 'utf8').replace('export default', 'const fixtureConfig =');
      return route.fulfill({ contentType: 'text/javascript', body: source + '\nexport default {...fixtureConfig,weather:null,portal:{directory:[]},start:{time:"day",weather:"clear"},plugins:["photo-probe"]};' });
    });
    await page.route('**/world/plugins/photo-probe/index.js', route => route.fulfill({ contentType: 'text/javascript', body: fixture }));
    try {
      await page.goto(`${base}${path}?lang=${lang}&debug`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => window.__home?.plugins || window.__homeStartupError, null, { timeout: 90000 });
      assert.equal(await page.evaluate(() => window.__homeStartupError || null), null);
      await page.evaluate(() => __home.rig.skipIntro());
      await page.waitForFunction(() => !__home.rig.introActive && !!__home.plugins.get('photo-probe'));
      const ordinary = page.locator('#photo-plugin-ordinary'), controls = page.locator('#photo-plugin-controls');
      assert.equal(await ordinary.isVisible(), true); assert.equal(await controls.isVisible(), false);
      for (let index = 0; index < 3; index++) {
        await page.evaluate(() => __home.photo.open());
        assert.equal(await ordinary.isVisible(), false); assert.equal(await controls.isVisible(), true);
        await page.evaluate(() => __home.photo.close());
        assert.equal(await ordinary.isVisible(), true); assert.equal(await controls.isVisible(), false);
      }
      await page.evaluate(() => __home.photo.open());
      await page.screenshot({ path: resolve(output, `${name}-preview.png`) });
      const image = await page.evaluate(async () => { const blob = await __home.photo.captureBlob(); return { type: blob.type, size: blob.size }; });
      assert.equal(image.type, 'image/png'); assert.ok(image.size > 1000);
      const failure = await page.evaluate(async () => {
        const original = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function(callback) { callback(null); };
        try { await __home.photo.captureBlob(); return null; } catch (error) { return error.message; }
        finally { HTMLCanvasElement.prototype.toBlob = original; }
      });
      assert.equal(failure, 'Photo encoding failed');
      assert.equal(await controls.isVisible(), true);
      assert.equal(await page.locator('#photoStudio').evaluate(element => element.classList.contains('capturing')), false);
      assert.equal(await page.locator('#photoSnapSave').isDisabled(), false);
      const cancellation = await page.evaluate(async () => {
        const pending = __home.photo.captureBlob(); __home.photo.close();
        try { await pending; return null; } catch (error) { return error.name; }
      });
      assert.equal(cancellation, 'AbortError'); assert.equal(await ordinary.isVisible(), true);
      await page.evaluate(() => __home.photo.open());
      assert.ok(await page.evaluate(async () => (await __home.photo.captureBlob()).size) > 1000);
      const events = await page.evaluate(() => __home.plugins.get('photo-probe').events);
      assert.ok(events.filter(event => event.event === 'captureStart').every(event => event.capturing && event.ordinaryHidden && event.controlsHidden));
      assert.deepEqual(events.filter(event => event.event === 'captureEnd').map(event => event.status), ['completed', 'failed', 'cancelled', 'completed']);
      const cleanup = await page.evaluate(() => {
        const probe = __home.plugins.get('photo-probe'), count = probe.events.length;
        __home.plugins.dispose(); __home.photo.close(); __home.photo.open(); __home.photo.dispose(); __home.photo.dispose(); __home.photo.open();
        return { unchanged: probe.events.length === count, state: __home.photo.getState(), hidden: document.getElementById('photoStudio').hidden };
      });
      assert.equal(cleanup.unchanged, true); assert.equal(cleanup.hidden, true);
      assert.deepEqual(cleanup.state, { open: false, capturing: false, disposed: true, cameraOwned: false });
      assert.equal(await ordinary.count(), 0); assert.deepEqual(errors, []);
      report.push({ scenario: name, image, events: events.length, cleanup: true, errors });
      console.log(`${name}: photo visibility, capture recovery and cleanup passed`);
    } catch (error) {
      await page.screenshot({ path: resolve(output, `${name}-failure.png`) }).catch(() => {});
      throw error;
    } finally { await context.close(); }
  }
  writeFileSync(resolve(output, 'report.json'), JSON.stringify(report, null, 2));
} finally {
  await browser?.close(); server.closeAllConnections(); await new Promise(done => server.close(done));
}
