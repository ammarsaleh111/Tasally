import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import bcrypt from 'bcrypt';

const base = new URL(process.env.API_BASE_URL || 'http://localhost:3001');
const database = new URL(process.env.DATABASE_URL);
for (const url of [base, database]) {
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'Use the disposable local app and database');
}

const toolRoot = process.env.TASALLY_BROWSER_TOOLS;
const require = createRequire(toolRoot ? resolve(toolRoot, 'package.json') : import.meta.url);
const playwright = require('playwright');
const engines = (process.env.TASALLY_BROWSER_ENGINES || 'chromium').split(',');
const email = `phase45-${randomUUID()}@example.test`;
const password = randomUUID();
const key = process.env.PAYMENT_WEBHOOK_SECRET;
assert.ok(key?.length >= 32, 'Start the isolated app with a dedicated webhook fixture key');
const db = postgres(database.href);
const passwordHash = await bcrypt.hash(password, 10);
const [{ id: userId }] = await db`
  INSERT INTO users (name, email, display_name, email_verified, password_hash)
  VALUES ('Phase 4 and 5', ${email}, 'Phase 4 and 5', now(), ${passwordHash})
  RETURNING id
`;

const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const fixture = async game => {
  const source = await readFile(new URL(`../../src/data/all-data/${date.slice(0, 7)}/${game}.json`, import.meta.url));
  return JSON.parse(source)[date];
};

async function login(page) {
  await page.getByRole('dialog').getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('dialog').getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('dialog').getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.waitForURL('**/premium?from=crossword');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
}

async function formJourney(page) {
  await page.goto('/games/crossword');
  await page.waitForURL('**/premium?from=crossword');
  await page.getByText(/32\.01–32\.99 EGP for 30 days/).waitFor();
  await page.getByRole('link', { name: /Sign in \/ Create Account/ }).click();
  await login(page);
}

async function payWithFixtures(page) {
  const request = page.request;
  const create = () => request.post('/api/payments/create-order', { data: { provider: 'VF_CASH' } });
  const pending = await create().then(response => response.json());
  assert.equal(pending.data.order.status, 'PENDING');
  const reused = await create().then(response => response.json());
  assert.equal(reused.data.order.id, pending.data.order.id);
  const sent = amount => ({
    sender: 'VF-Cash',
    rawMessage: `Received ${amount} EGP`,
    externalTxId: randomUUID(),
  });
  const webhook = (data, apiKey = key) => request.post('/api/webhooks/payment', {
    data, headers: { 'x-api-key': apiKey },
  });

  assert.equal((await webhook(sent(pending.data.order.expectedAmount), 'fixture-invalid-key')).status(), 401);
  await db`UPDATE payment_orders SET expires_at = now() - interval '1 minute' WHERE id = ${pending.data.order.id}`;
  const late = await webhook(sent(pending.data.order.expectedAmount)).then(response => response.json());
  assert.equal(late.reason, 'no_matching_order');
  const expired = await request.get(`/api/payments/status?orderId=${pending.data.order.id}`).then(response => response.json());
  assert.equal(expired.data.order.status, 'EXPIRED');
  assert.equal(expired.data.membership.isPremium, false);
  assert.equal((await request.post('/api/groups', { data: { name: 'Before activation' } })).status(), 403);

  const active = await create().then(response => response.json());
  const receipt = sent(active.data.order.expectedAmount);
  const matched = await webhook(receipt).then(response => response.json());
  assert.equal(matched.matched, true);
  assert.equal(matched.orderId, active.data.order.id);
  const replay = await webhook(receipt).then(response => response.json());
  assert.equal(replay.duplicate, true);
  const confirmed = await request.get(`/api/payments/status?orderId=${active.data.order.id}`).then(response => response.json());
  assert.equal(confirmed.data.order.status, 'PAID');
  assert.equal(confirmed.data.membership.premiumUntil, matched.premiumUntil);
  await page.reload();
  await page.getByRole('link', { name: 'Continue to Mini Crossword' }).waitFor();
  console.log('PASS Cash checkout rejection, expiration, confirmation and duplicate events');
}

function findStrandsPaths(puzzle) {
  const { grid, words, spangramPath } = puzzle;
  const key = (row, col) => row * grid[0].length + col;
  const used = new Set(spangramPath.map(([row, col]) => key(row, col)));

  function* paths(word, row, col, prefix = []) {
    if (grid[row]?.[col]?.toUpperCase() !== word[0] || used.has(key(row, col))) return;
    used.add(key(row, col));
    const path = [...prefix, [row, col]];
    try {
      if (word.length === 1) yield path;
      else {
        for (let r = row - 1; r <= row + 1; r++) {
          for (let c = col - 1; c <= col + 1; c++) yield* paths(word.slice(1), r, c, path);
        }
      }
    } finally { used.delete(key(row, col)); }
  }

  function solve(index) {
    if (index === words.length) return [];
    for (let row = 0; row < grid.length; row++) {
      for (let col = 0; col < grid[row].length; col++) {
        for (const path of paths(words[index].toUpperCase(), row, col)) {
          const rest = solve(index + 1);
          if (rest) return [path, ...rest];
        }
      }
    }
    return null;
  }

  const pathsByWord = solve(0);
  assert.ok(pathsByWord, 'Published Strands puzzle has nonoverlapping solution paths');
  return [...pathsByWord, spangramPath];
}

async function completeGames(page) {
  const crossword = await fixture('crossword');
  const started = () => page.waitForResponse(response => response.url().endsWith('/api/games/ranked/start') && response.ok(), { timeout: 45000 });
  await Promise.all([started(), page.getByRole('link', { name: 'Continue to Mini Crossword' }).click()]);
  await page.getByRole('group', { name: 'Crossword tiles' }).waitFor();
  const results = [];
  const track = response => {
    if (response.url().endsWith('/api/results') && response.request().method() === 'POST') results.push(response);
  };
  page.on('response', track);
  async function result(game) {
    if (!results.length) {
      await page.waitForResponse(response => response.url().endsWith('/api/results'), { timeout: 10000 }).catch(() => null);
    }
    const saved = results.shift();
    assert.ok(saved, `${game} posted a ranked result`);
    assert.ok(saved.ok(), `${game} result saved (${saved.status()}) ${saved.ok() ? '' : await saved.text()}`);
    console.log(`PASS ${game} completed and saved`);
  }
  for (const [row, cells] of crossword.grid.entries()) {
    for (const [col, letter] of cells.entries()) {
      if (!/^[A-Z]$/i.test(letter)) continue;
      const tile = page.locator(`[data-crossword-cell="${row}-${col}"]`);
      if (await tile.getAttribute('aria-label').then(label => label.includes('locked'))) continue;
      await tile.click();
      await page.keyboard.press(letter.toUpperCase());
    }
  }
  await page.getByRole('heading', { name: 'Crossword solved!' }).waitFor();
  await result('Mini Crossword');

  const spelling = await fixture('spelling');
  await Promise.all([started(), page.goto('/games/spelling')]);
  await page.getByRole('group', { name: 'Spelling Bee letters' }).waitFor();
  for (const word of spelling.validWords) {
    await page.keyboard.type(word.toLowerCase());
    await page.keyboard.press('Enter');
  }
  await page.getByRole('heading', { name: 'Spelling Bee complete!' }).waitFor();
  await result('Spelling Bee');

  const strands = await fixture('strands');
  await Promise.all([started(), page.goto('/games/strands')]);
  await page.getByRole('group', { name: 'Strands tiles' }).waitFor();
  for (const path of findStrandsPaths(strands)) {
    for (const [row, col] of path) {
      await page.locator(`button[data-r="${row}"][data-c="${col}"]`).focus();
      await page.keyboard.press('Space');
    }
    await page.keyboard.press('Enter');
  }
  await page.getByRole('dialog').getByRole('button', { name: 'Share Results' }).waitFor();
  await result('Strands');
  page.off('response', track);
}

async function pwaJourney(browser) {
  const context = await browser.newContext({ baseURL: base.href });
  try {
    const page = await context.newPage();
    await page.goto('/');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.evaluate(() => navigator.serviceWorker.register('/sw.js?v=phase45-fixture', { updateViaCache: 'none' }).then(() => true));
    await page.getByRole('button', { name: 'Update now' }).waitFor();
    await Promise.all([
      page.waitForEvent('load'),
      page.getByRole('button', { name: 'Update now' }).click(),
    ]);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.includes('phase45-fixture'));
    console.log('PASS A waiting service worker prompts, activates on request, and reloads the tab');
  } finally {
    await context.close();
  }
}

try {
  for (const [index, engine] of engines.entries()) {
    const browser = await playwright[engine].launch({
      timeout: 30000,
      executablePath: engine === 'chromium' ? process.env.TASALLY_BROWSER_EXECUTABLE : undefined,
    });
    try {
      const context = await browser.newContext({ baseURL: base.href, serviceWorkers: 'block' });
      await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
      await context.addInitScript(() => {
        const seen = { global: true, crossword: true, spelling: true, strands: true, wordle: true };
        localStorage.setItem('tasally-tutorials-v1', JSON.stringify({ version: 1, seen, autoShown: seen, lastStep: {} }));
      });
      const page = await context.newPage();
      page.setDefaultTimeout(25000);
      await formJourney(page);

      if (index === 0) {
        await payWithFixtures(page);
        await completeGames(page);
        const group = await page.request.post('/api/groups', { data: { name: 'Phase 5 group fixture' } });
        assert.equal(group.status(), 201);
        await page.goto('/groups');
        await page.getByText('Phase 5 group fixture').first().waitFor();
        const me = await page.request.get('/api/identity/me').then(res => res.json());
        const name = me.data.identity.displayName;
        await page.goto('/profile');
        await page.getByRole('heading').getByText(name, { exact: true }).waitFor();
        const board = await page.request.get(`/api/leaderboard/daily?game=crossword&date=${date}`).then(res => res.json());
        assert.ok(board.leaderboard.some(entry => entry.playerName === name && entry.success), 'Ranked result reaches the public leaderboard');
        console.log('PASS Premium group creation, account profile, and public leaderboard');
      } else {
        await page.getByRole('link', { name: 'Continue to Mini Crossword' }).click();
        await page.getByRole('group', { name: 'Crossword tiles' }).waitFor();
        for (const game of ['spelling', 'strands']) {
          await page.goto(`/games/${game}`);
          await page.getByRole('group', { name: game === 'spelling' ? 'Spelling Bee letters' : 'Strands tiles' }).waitFor();
        }
      }
      console.log(`PASS ${engine} guest price, sign-in return, and Premium entry`);
      await context.close();
      if (engine === 'chromium') await pwaJourney(browser);
    } finally {
      await browser.close();
    }
  }
} finally {
  await db.end();
}
