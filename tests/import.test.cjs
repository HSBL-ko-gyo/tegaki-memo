const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright-core');

const url = process.env.MEMO_TEST_URL || 'http://127.0.0.1:8000/';
const legacy = 'tegaki-memo:draft:v1';
const navy = '152634', white = 'ffffff', orange = 'fcb123', mint = '66dbce';
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
});
after(async () => browser?.close());

async function open(t, width) {
  const mobile = width < 500;
  const viewport = { width, height: width === 320 ? 640 : 844 };
  const page = await browser.newPage({
    viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (!req.url().startsWith('blob:') && (req.method() !== 'GET' || !req.url().startsWith(url))) errors.push(req.method() + ' ' + req.url());
  });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await ready(page);
  return page;
}

async function ready(page) {
  await page.waitForFunction(() => !document.querySelector('#import').disabled);
}

async function reload(page) {
  await page.reload();
  await ready(page);
}

// Make the fixture locally. Never use a photo from the user's device.
async function image(page, hex, noisy = false) {
  const data = await page.evaluate(({ hex, noisy }) => {
    const c = document.createElement('canvas');
    c.width = c.height = noisy ? 1700 : 64;
    const g = c.getContext('2d');
    if (noisy) {
      const pixels = g.createImageData(c.width, c.height);
      let seed = 13;
      for (let i = 0; i < pixels.data.length; ++i) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        pixels.data[i] = i % 4 === 3 ? 255 : seed >>> 24;
      }
      g.putImageData(pixels, 0, 0);
    } else {
      g.fillStyle = '#' + hex;
      g.fillRect(0, 0, c.width, c.height);
    }
    return c.toDataURL().split(',')[1];
  }, { hex, noisy });
  return { name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

async function load(page, file) {
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), press(page, '#import')]);
  await picker.setFiles(file);
  await page.waitForFunction(() => !document.querySelector('#import').disabled);
}

async function press(page, selector) {
  if (page.viewportSize().width < 500) await page.tap(selector);
  else await page.click(selector);
}

async function line(page, y) {
  const box = await page.locator('#canvas').boundingBox();
  const from = box.x + box.width * 0.3, to = box.x + box.width * 0.7;
  const row = box.y + y * box.height;
  if (page.viewportSize().width < 500) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: x == null ? [] : [{ x, y: row }],
    });
    await touch('touchStart', from);
    for (let i = 1; i <= 8; ++i) await touch('touchMove', from + (to - from) * i / 8);
    // Stop at the end of the line so the next tap is not consumed by a fling.
    await new Promise(resolve => setTimeout(resolve, 150));
    await touch('touchEnd');
    await cdp.detach();
  } else {
    await page.mouse.move(from, row);
    await page.mouse.down();
    await page.mouse.move(to, row, { steps: 8 });
    await page.mouse.up();
  }
}

async function samples(page, png) {
  return page.evaluate(async bytes => {
    let c = document.querySelector('#canvas');
    if (bytes) {
      const im = new Image();
      im.src = 'data:image/png;base64,' + bytes;
      await im.decode();
      if (im.naturalWidth !== c.width || im.naturalHeight !== c.height) throw Error('Wrong PNG size');
      c = document.createElement('canvas');
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      c.getContext('2d').drawImage(im, 0, 0);
    }
    return [0.42, 0.5, 0.58].map(y =>
      [...c.getContext('2d').getImageData(c.width / 2, c.height * y, 1, 1).data]
        .slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''));
  }, png);
}

async function clear(page) {
  await press(page, '#clear');
  await press(page, '#clear-check [value=clear]');
  await page.waitForFunction(() => document.querySelector('#clear').disabled);
}

for (const width of [320, 390, 1280]) {
  test(width + 'px: import, replace, undo, redo, download, reload, erase and clear', async t => {
    const p = await open(t, width);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('header button')].every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.width >= 32;
      })));
    const first = await image(p, orange), second = await image(p, mint);
    await line(p, 0.42);
    assert.deepEqual(await samples(p), [navy, white, white]);
    await load(p, first);
    assert.deepEqual(await samples(p), [navy, orange, orange]);
    await press(p, '#undo');
    assert.deepEqual(await samples(p), [navy, white, white]);
    await press(p, '#redo');
    assert.deepEqual(await samples(p), [navy, orange, orange]);
    await line(p, 0.58);
    await load(p, second);
    assert.deepEqual(await samples(p), [navy, mint, navy]);
    await press(p, '#undo');
    assert.deepEqual(await samples(p), [navy, orange, navy]);
    await press(p, '#redo');
    const [download] = await Promise.all([p.waitForEvent('download'), press(p, '#save')]);
    const png = await fs.readFile(await download.path());
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual(await samples(p, png.toString('base64')), [navy, mint, navy]);
    await reload(p);
    assert.deepEqual(await samples(p), [navy, mint, navy]);
    assert(await p.isDisabled('#undo'));
    await press(p, '[data-tool=erase]');
    await line(p, 0.42);
    assert.deepEqual(await samples(p), [mint, mint, navy]);
    await reload(p);
    assert.deepEqual(await samples(p), [mint, mint, navy]);
    await clear(p);
    await reload(p);
    assert.deepEqual(await samples(p), [white, white, white]);
    assert(await p.isDisabled('#clear'));
    assert(await p.isDisabled('#undo'));
  });
}

test('a failed migration preserves the old PNG until the next successful save', async t => {
  const p = await open(t, 390);
  const old = await p.evaluate(key => {
    const c = document.createElement('canvas');
    c.width = 390; c.height = 654;
    const g = c.getContext('2d');
    g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#152634'; g.fillRect(100, 270, 190, 10);
    const value = JSON.stringify({ png: c.toDataURL() });
    localStorage.setItem(key, value);
    sessionStorage.setItem('failOnce', '1');
    return value;
  }, legacy);
  await p.addInitScript(() => {
    if (sessionStorage.getItem('failOnce')) {
      sessionStorage.removeItem('failOnce');
      IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    }
  });
  await reload(p);
  await p.getByText(/下書きを保存できません/).waitFor();
  assert.equal(await p.evaluate(k => localStorage.getItem(k), legacy), old);
  assert.deepEqual(await samples(p), [navy, white, white]);
  await reload(p);
  await p.waitForFunction(k => localStorage.getItem(k) === null, legacy);
  assert.deepEqual(await samples(p), [navy, white, white]);
  await load(p, await image(p, mint));
  assert.deepEqual(await samples(p), [navy, mint, mint]);
  await clear(p);
  await reload(p);
  assert.deepEqual(await samples(p), [white, white, white]);
});

test('oversize PNG, failed replacement and delete leave only the intended draft', async t => {
  const p = await open(t, 390);
  const large = await image(p, null, true);
  assert(large.buffer.length > 5 * 1024 * 1024);
  await load(p, large);
  const pixels = await samples(p);
  assert.notDeepEqual(pixels, [white, white, white]);
  assert(await p.evaluate(() => Math.max(canvas.width, canvas.height) <= 1400));
  await reload(p);
  assert.deepEqual(await samples(p), pixels);
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const result = put.apply(this, args);
      this.transaction.abort();
      return result;
    };
  });
  await load(p, await image(p, orange));
  await p.getByText(/下書きを保存できません/).waitFor();
  assert.deepEqual(await samples(p), [orange, orange, orange]);
  await reload(p);
  assert.deepEqual(await samples(p), pixels);
  await clear(p);
  await reload(p);
  assert.deepEqual(await samples(p), [white, white, white]);
});

test('a fill changes only the selected region, with eraser and eyedropper using the new background', async t => {
  const p = await open(t, 1280);
  await line(p, 0.42);
  await load(p, await image(p, orange));
  await press(p, '[data-tool=fill]');
  const box = await p.locator('#canvas').boundingBox();
  const tap = y => p.mouse.click(box.x + box.width / 2, box.y + box.height * y);
  await tap(0.5);
  assert.deepEqual(await samples(p), [navy, navy, navy]);
  await load(p, await image(p, mint));
  await press(p, '[data-tool=erase]');
  await tap(0.5);
  assert.deepEqual(await samples(p), [navy, mint, navy]);
  await press(p, '[data-tool=eye]');
  await tap(0.5);
  await tap(0.58);
  assert.deepEqual(await samples(p), [navy, mint, mint]);
  await press(p, '#undo');
  assert.deepEqual(await samples(p), [navy, mint, navy]);
  await clear(p);
  await press(p, '#undo');
  assert.deepEqual(await samples(p), [navy, mint, navy]);
  await press(p, '#redo');
  await reload(p);
  assert.deepEqual(await samples(p), [white, white, white]);
});

test('a plain draft survives reload and an unreadable image does not enter history', async t => {
  const p = await open(t, 320);
  await line(p, 0.42);
  await reload(p);
  assert.deepEqual(await samples(p), [navy, white, white]);
  await load(p, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
  await p.getByText(/画像を開けませんでした/).waitFor();
  assert.deepEqual(await samples(p), [navy, white, white]);
  assert(await p.isDisabled('#undo'));
  await press(p, '#clear');
  await press(p, '#clear-check [value=cancel]');
  await reload(p);
  assert.deepEqual(await samples(p), [navy, white, white]);
});
