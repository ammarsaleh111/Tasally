#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const nextBinary = createRequire(import.meta.url).resolve('next/dist/bin/next');

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/`);
      if (res.status > 0) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Production server did not start in time');
}

async function verifyDiscoveryAndBudgets() {
  const home = await fetch(BASE_URL, { headers: { Accept: 'text/html' } });
  const html = await home.text();
  const dictionary = JSON.parse(readFileSync(new URL('../src/data/dictionary/common-english-words.json', import.meta.url)));
  const markers = dictionary.filter(word => word.length > 12).slice(10, 25);
  const assets = new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g)]
    .map(match => match[1]));
  let javascript = 0;
  let styles = 0;
  for (const asset of assets) {
    const response = await fetch(BASE_URL + asset);
    assert.ok(response.ok, asset);
    const body = Buffer.from(await response.arrayBuffer());
    if (asset.endsWith('.js')) {
      javascript += gzipSync(body).length;
      assert.ok(!markers.every(marker => body.includes(marker)), `Home eagerly downloads the dictionary via ${asset}`);
    } else styles += gzipSync(body).length;
  }
  assert.ok(javascript > 0 && javascript <= 260 * 1024, `Home JavaScript budget: ${javascript} gzip bytes`);
  assert.ok(styles > 0 && styles <= 30 * 1024, `Home CSS budget: ${styles} gzip bytes`);
  console.log(`Cold home assets: ${javascript} B JavaScript and ${styles} B CSS (gzip)`);

  const enforced = home.headers.get('content-security-policy');
  const reporting = home.headers.get('content-security-policy-report-only');
  const nonce = reporting?.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(enforced && !enforced.includes("'unsafe-eval'"));
  if (!process.env.VERCEL_ENV && process.env.CONTEXT !== 'production') {
    assert.ok(!enforced.includes('upgrade-insecure-requests'), 'Local production smoke uses HTTP');
  }
  assert.ok(nonce && html.includes(`nonce="${nonce}"`), 'Report-only nonce reaches the rendered scripts');
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 1);

  const checkPng = async (path, width, height) => {
    const response = await fetch(BASE_URL + path);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.ok(response.ok && response.headers.get('content-type')?.startsWith('image/png'));
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], path);
    assert.equal(bytes.readUInt32BE(16), width, path);
    assert.equal(bytes.readUInt32BE(20), height, path);
  };
  for (const [word, expected] of [['crane', true], ['zzzzz', false]]) {
    const response = await fetch(BASE_URL + '/api/word-validation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word, game: 'wordle' }),
    });
    assert.equal((await response.json()).valid, expected, word);
  }
  const manifest = await fetch(BASE_URL + '/manifest.webmanifest').then(res => res.json());
  const arabic = await fetch(BASE_URL + '/manifest-ar.webmanifest').then(res => res.json());
  assert.equal(manifest.orientation, 'any');
  assert.equal(arabic.dir, 'rtl');
  assert.equal(arabic.lang, 'ar');
  assert.equal(arabic.id, manifest.id);
  await checkPng(manifest.screenshots[0].src, 1200, 630);
  await checkPng('/opengraph-image', 1200, 630);
  await checkPng('/icons/apple-touch-icon-180.png', 180, 180);
  const sitemap = await fetch(BASE_URL + '/sitemap.xml').then(res => res.text());
  assert.match(sitemap, /\/premium<\/loc>/);
  assert.doesNotMatch(sitemap, /\/games\/(crossword|spelling|strands)<\/loc>|month=/);
  const premium = await fetch(BASE_URL + '/premium?from=crossword').then(res => res.text());
  assert.match(premium, /rel="canonical" href="https?:\/\/[^"]+\/premium"/);
  assert.match(premium, /32\.01–32\.99 EGP/);
  const arabicHome = await fetch(BASE_URL + encodeURI('/تسالي')).then(res => res.text());
  assert.match(arabicHome, /rel="manifest" href="\/manifest-ar\.webmanifest"/);
  assert.match(html, /hrefLang="ar" href="https?:\/\/[^"]+\/%D8%AA%D8%B3%D8%A7%D9%84%D9%8A"/);
  const arabicEnglish = arabicHome.match(/hrefLang="en" href="([^"]+)"/)?.[1];
  assert.ok(arabicEnglish && new URL(arabicEnglish).pathname === '/', 'Arabic home links back to the English home');
}

async function main() {
  const server = spawn(
    process.execPath,
    [nextBinary, 'start', '-p', String(PORT), '-H', '127.0.0.1'],
    { stdio: 'pipe' }
  );

  let serverLogs = '';
  server.stdout.on('data', (d) => (serverLogs += d.toString()));
  server.stderr.on('data', (d) => (serverLogs += d.toString()));

  try {
    await waitForServer();
    await verifyDiscoveryAndBudgets();

    const routes = [
      ['/', 200],
      ['/games', 200],
      ['/games/wordle', 200],
      ['/games/crossword', 307],
      ['/games/numbers', 200],
      ['/games/trivia', 200],
      ['/games/waffle', 200],
      ['/games/combinations', 200],
      ['/games/spelling', 307],
      ['/games/connections', 200],
      ['/games/strands', 307],
      ['/login', 200],
      ['/admin/login', 200],
      ['/groups', 307],
      ['/leaderboard', 200],
      ['/profile', 200],
      ['/this-route-does-not-exist-404', 404],
      ['/robots.txt', 200],
      ['/sitemap.xml', 200],
      ['/sw.js', 200],
      ['/manifest.webmanifest', 200],
      ['/تسالي', 200],
      ['/العاب-تسالي', 200],
      ['/العاب-ذكاء-يومية', 200],
      ['/الأسئلة-الشائعة', 307],
    ];

    for (const [route, expectedStatus] of routes) {
      const res = await fetch(`${BASE_URL}${route}`, { redirect: 'manual' });
      assert.equal(
        res.status,
        expectedStatus,
        `Expected ${route} to return ${expectedStatus}, got ${res.status}`
      );
      const premiumEntry = {
        '/games/crossword': 'crossword',
        '/games/spelling': 'spelling',
        '/games/strands': 'strands',
        '/groups': 'groups',
      }[route];
      if (premiumEntry) {
        const destination = new URL(res.headers.get('location'), BASE_URL);
        assert.equal(destination.pathname, '/premium', `Unexpected redirect for ${route}`);
        assert.equal(destination.searchParams.get('from'), premiumEntry, `Unexpected Premium entry for ${route}`);
      }
      if (route === '/' || route === '/games') {
        const target = route === '/' ? '/games' : '/games/wordle';
        assert.ok((await res.text()).includes(`href="${target}"`), `Missing server-rendered play link on ${route}`);
      }
      if (expectedStatus === 200 && route.startsWith('/games/')) {
        const html = await res.text();
        assert.ok(html.includes('<!DOCTYPE html>') || html.includes('<html'), `Invalid HTML on ${route}`);
        // Verify static CSS/JS chunk links in HTML return 200 with proper MIME
        const jsMatches = [...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].slice(0, 2);
        for (const m of jsMatches) {
          const assetRes = await fetch(`${BASE_URL}${m[1]}`);
          assert.equal(assetRes.status, 200, `Asset ${m[1]} returned ${assetRes.status}`);
          const ct = assetRes.headers.get('content-type') || '';
          assert.ok(ct.includes('javascript'), `Expected JS MIME for ${m[1]}, got ${ct}`);
        }
      }
    }

    // Crossword data is Premium-only; anonymous smoke requests must be denied.
    for (const date of ['2026-11-25', '2026-08-15']) {
      const response = await fetch(`${BASE_URL}/api/crossword/daily?date=${date}`);
      assert.equal(response.status, 401, `Expected unauthorized crossword response for ${date}, got ${response.status}`);
      const payload = await response.json();
      assert.equal(payload.error.code, 'PREMIUM_REQUIRED');
    }

    // Check /api/health returns 200 or 503 JSON (never 500 HTML crash)
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    assert.ok([200, 503].includes(healthRes.status), `Unexpected /api/health status ${healthRes.status}`);
    const healthJson = await healthRes.json();
    assert.ok(['healthy', 'unhealthy', 'degraded'].includes(healthJson.status));

    console.log(`✅ All production smoke checks passed (${routes.length} routes, static JS MIME, crossword API, health API).`);
  } finally {
    server.kill('SIGTERM');
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Production smoke test failed:', err);
  process.exit(1);
});
