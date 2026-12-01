const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { createReadStream, existsSync, mkdirSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { createServer: createNetServer } = require('node:net');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '..');
const shots = process.env.PHONE_SHOTS || join(root, 'docs/screenshots/phone-390');
let port;
let app;

// Pages that are allowed to overflow the 390px viewport. Add an issue number
// if the check finds a real overflow on main; do not fix it in this change.
const overflowAllow = new Set(
  (process.env.PHONE_OVERFLOW_ALLOW || '').split(',').map((s) => s.trim()).filter(Boolean),
);

const pages = [
  { name: 'mine', hash: '#mine' },
  { name: 'cfb', hash: '#cfb' },
  { name: 'cbb', hash: '#cbb' },
  { name: 'nfl', hash: '#nfl' },
  { name: 'nba', hash: '#nba' },
  { name: 'bets', hash: '#bets' },
  { name: 'blitz', hash: '#blitz' },
  { name: 'social', hash: '#social' },
  { name: 'settings', hash: '#settings' },
];

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};

let browser;
let server;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.unref();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port: next } = probe.address();
      probe.close((err) => (err ? reject(err) : resolve(next)));
    });
  });
}


function startServer() {
  return new Promise((resolve, reject) => {
    const httpServer = createServer((req, res) => {
      try {
        const url = new URL(req.url, app);
        const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
        const file = join(root, relative);
        if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
          res.writeHead(404).end();
          return;
        }
        res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
        createReadStream(file).pipe(res);
      } catch (err) {
        res.writeHead(500).end(String(err));
      }
    });
    httpServer.once('error', reject);
    httpServer.listen(port, '127.0.0.1', () => resolve(httpServer));
  });
}

async function audit(page, entry) {
  const errors = [];
  const onConsole = (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  };
  const onError = (err) => errors.push(String(err && err.message ? err.message : err));
  page.on('console', onConsole);
  page.on('pageerror', onError);
  await page.goto(app + entry.hash, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const measure = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const clientWidth = doc.clientWidth;
    const scrollWidth = Math.max(doc.scrollWidth, body ? body.scrollWidth : 0);
    return { clientWidth, scrollWidth, overflow: scrollWidth > clientWidth + 1 };
  });
  mkdirSync(shots, { recursive: true });
  await page.screenshot({
    path: join(shots, entry.name + '.png'),
    animations: 'disabled',
  });
  page.off('console', onConsole);
  page.off('pageerror', onError);
  const ignored = overflowAllow.has(entry.name);
  return { errors, measure, ignored };
}

before(async () => {
  port = Number(process.env.PORT) || await freePort();
  app = 'http://127.0.0.1:' + port + '/';
  server = await startServer();
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

for (const entry of pages) {
  test('390px ' + entry.name + ' has no page overflow or console errors', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'docs.google.com' || url.hostname.endsWith('googleusercontent.com')) {
        const tqx = url.searchParams.get('tqx') || '';
        const cb = /responseHandler:([^;]+)/.exec(tqx);
        if (cb) {
          const payload = { status: 'ok', table: { cols: [], rows: [] } };
          return route.fulfill({
            contentType: 'application/javascript',
            body: cb[1] + '(' + JSON.stringify(payload) + ');',
          });
        }
        return route.fulfill({ contentType: 'text/csv; charset=utf-8', body: 'id,date\n' });
      }
      if (url.hostname.endsWith('espn.com')) {
        if (url.pathname.endsWith('/scoreboard')) return route.fulfill({ json: { events: [] } });
        if (url.pathname.endsWith('/summary')) return route.fulfill({ json: { header: {} } });
        return route.fulfill({ json: {} });
      }
      if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('script.googleusercontent.com')) {
        return route.fulfill({ contentType: 'application/json', body: '{"status":"ok"}' });
      }
      return route.continue();
    });
    const { errors, measure, ignored } = await audit(page, entry);
    await context.close();
    assert.deepEqual(errors, [], entry.name + ' console: ' + errors.join(' | '));
    if (measure.overflow && ignored) return;
    assert.equal(
      measure.overflow,
      false,
      entry.name + ' overflow ' + measure.scrollWidth + 'px at ' + measure.clientWidth + 'px viewport',
    );
  });
}
