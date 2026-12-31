import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const base = new URL(process.env.API_BASE_URL || 'http://localhost:3000');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a local Tasally server');
const toolRoot = process.env.TASALLY_BROWSER_TOOLS;
const require = createRequire(toolRoot ? resolve(toolRoot, 'package.json') : import.meta.url);
const { chromium } = require('playwright');
const axePath = require.resolve('axe-core/axe.min.js');
const browser = await chromium.launch({ executablePath: process.env.TASALLY_BROWSER_EXECUTABLE });
const cairoDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const free = ['wordle', 'connections', 'numbers', 'trivia', 'waffle', 'combinations'];
const premium = ['crossword', 'spelling', 'strands'];
const email = process.env.TASALLY_BROWSER_EMAIL;
const password = process.env.TASALLY_BROWSER_PASSWORD;
const problems = [];

async function check(name, run) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    problems.push(name);
    console.error(`FAIL ${name}\n${error.stack}`);
  }
}

async function goto(page, path, status = 200) {
  const response = await page.goto(new URL(path, base).href, { waitUntil: 'load', timeout: 60000 });
  assert.equal(response.status(), status);
}

async function assertDialogKeyboard(page, dialog) {
  await dialog.waitFor();
  const bounds = await dialog.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height + 1, 'Dialog is within viewport');
  for (const key of ['Tab', 'Shift+Tab', 'Tab']) {
    await page.keyboard.press(key);
    assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), 'Focus stays in the modal');
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
}

try {
  for (const viewport of [{ width: 390, height: 620 }, { width: 1280, height: 800 }]) {
    const context = await browser.newContext({ viewport, timezoneId: 'America/Los_Angeles', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    await context.addInitScript(ids => {
      const seen = Object.fromEntries(ids.map(id => [id, true]));
      localStorage.setItem('tasally-tutorials-v1', JSON.stringify({ version: 1, seen, autoShown: seen, lastStep: {} }));
    }, ['global', ...free, ...premium]);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);

    await check(`install button stays in its header slot at ${viewport.width}px`, async () => {
      await goto(page, '/');
      await page.getByRole('button', { name: 'How to play' }).waitFor();
      await page.waitForLoadState('load');
      await page.evaluate(() => {
        const event = new Event('beforeinstallprompt', { cancelable: true });
        window.dispatchEvent(event);
      });
      const install = page.getByRole('button', { name: 'Install App' });
      if (viewport.width < 1024) {
        assert.equal(await install.count(), 0);
      } else {
        await install.waitFor();
        assert.equal(await install.evaluate(button => {
          const rect = button.getBoundingClientRect();
          return button.closest('nav')?.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }), true);
      }
      const navigation = page.getByRole('navigation', { name: 'Main', exact: true });
      if (viewport.width < 1024) await navigation.getByRole('button', { name: 'Toggle menu' }).click();
      assert.equal(await navigation.getByRole('link', { name: 'Premium', exact: true }).count(), 1);
    });

    await check(`login labels, focus restoration, and axe at ${viewport.width}px`, async () => {
      await goto(page, '/login');
      const signIn = page.getByRole('dialog', { name: 'Sign In' });
      await signIn.getByLabel('Email', { exact: true }).waitFor();
      await signIn.getByLabel('Password', { exact: true }).waitFor();
      await assertDialogKeyboard(page, signIn);
      const trigger = page.getByRole('button', { name: 'Open Sign In' });
      await trigger.click();
      await assertDialogKeyboard(page, signIn);
      await page.waitForFunction(() => document.activeElement?.textContent.trim() === 'Open Sign In');
      await trigger.click();
      await signIn.getByRole('button', { name: 'Register' }).click();
      const registration = page.getByRole('dialog', { name: 'Create Account' });
      await registration.getByLabel('Email', { exact: true }).waitFor();
      await page.addScriptTag({ path: axePath });
      const violations = await page.evaluate(async () => (await window.axe.run('dialog', {
        runOnly: ['label', 'aria-dialog-name', 'color-contrast'],
      })).violations.map(v => v.id));
      assert.deepEqual(violations, []);
    });

    await check(`Arabic server HTML and client navigation at ${viewport.width}px`, async () => {
      for (const route of ['/تسالي', '/العاب-تسالي', '/العاب-ذكاء-يومية']) {
        const response = await context.request.get(new URL(route, base).href);
        assert.match((await response.text()).slice(0, 100), /<html[^>]+lang="ar"[^>]+dir="rtl"/);
      }
      await goto(page, '/تسالي');
      assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
      await page.getByRole('link', { name: 'عرض جميع الأسئلة الشائعة' }).click();
      await page.waitForURL('**/faq');
      await page.locator('html[lang=en][dir=ltr]').waitFor();
    });

    for (const route of ['/admin', '/badges', '/phase3-missing-route']) {
      await check(`hydration on ${route} at ${viewport.width}px`, async () => {
        const errors = [];
        const onError = error => errors.push(error.message);
        page.on('pageerror', onError);
        try {
          await goto(page, route, route === '/phase3-missing-route' ? 404 : 200);
          await page.getByRole('heading').first().waitFor();
          await page.waitForLoadState('load');
          assert.equal(await page.getByRole('main').count(), 1);
          assert.deepEqual(errors, []);
        } finally {
          page.off('pageerror', onError);
        }
      });
    }

    if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) {
      await check(`authenticated admin dashboard hydration at ${viewport.width}px`, async () => {
        const adminContext = await browser.newContext({ viewport, serviceWorkers: 'block' });
        try {
          await adminContext.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
          const admin = await adminContext.newPage();
          const errors = [];
          admin.on('pageerror', error => errors.push(error.message));
          await goto(admin, '/admin/login');
          await admin.getByLabel('Username').fill(process.env.ADMIN_USERNAME);
          await admin.getByLabel('Password').fill(process.env.ADMIN_PASSWORD);
          await admin.getByRole('button', { name: 'Access Dashboard' }).click();
          await admin.waitForURL(url => url.pathname === '/admin', { timeout: 45000 });
          await admin.getByRole('heading', { name: /Admin Dashboard/i }).waitFor();
          await admin.reload({ waitUntil: 'load' });
          await admin.getByRole('heading', { name: /Admin Dashboard/i }).waitFor();
          assert.deepEqual(errors, []);
        } finally {
          await adminContext.close();
        }
      });
    }

    for (const game of [...free, ...premium]) {
      if (game === premium[0]) {
        if (!email || !password) {
          console.log('SKIP three premium surfaces without an isolated premium fixture');
          break;
        }
        await goto(page, '/login');
        await page.getByLabel('Email', { exact: true }).fill(email);
        await page.getByLabel('Password', { exact: true }).fill(password);
        await page.getByRole('dialog').getByRole('button', { name: 'Sign In', exact: true }).click();
        await page.waitForURL(url => url.pathname === '/', { timeout: 45000 });
      }

      await check(`${game} surface at ${viewport.width}px`, async () => {
        await goto(page, `/games/${game}`);
        if (game === 'wordle') {
          await page.locator('button time').waitFor();
          await page.getByRole('button', { name: /Daily Puzzle/ }).click();
          await page.getByRole('grid', { name: 'Wordle guesses' }).waitFor();
        }
        await page.locator('h1').first().waitFor();
        assert.equal(await page.getByRole('main').count(), 1);
        assert.ok(await page.locator('main [role=status]').count(), 'Game exposes a live status');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow');
        if (game === 'wordle') {
          const grid = page.getByRole('grid', { name: 'Wordle guesses' });
          assert.equal(await grid.getByRole('row').count(), 6);
          assert.equal(await grid.getByRole('gridcell').count(), 30);
          assert.equal(await page.locator('header time').getAttribute('datetime'), cairoDate);
          await page.keyboard.press('A');
          await grid.getByText('A', { exact: true }).waitFor();
        } else if (['connections', 'combinations', 'waffle', 'spelling', 'strands'].includes(game)) {
          const groupNames = { connections: 'Connections tiles', combinations: 'Word fragments', waffle: 'Waffle tiles', spelling: 'Spelling Bee letters', strands: 'Strands tiles' };
          const group = page.getByRole('group', { name: groupNames[game] });
          const first = group.locator('button[tabindex="0"]');
          await first.focus();
          const original = await first.getAttribute('data-grid-position');
          await page.keyboard.press('ArrowRight');
          if (await page.locator(':focus').getAttribute('data-grid-position') === original) {
            await page.keyboard.press('ArrowDown');
          }
          assert.notEqual(await page.locator(':focus').getAttribute('data-grid-position'), original);
          await page.keyboard.press('Space');
          if (game !== 'spelling') {
            assert.equal(await page.locator(':focus').getAttribute('aria-pressed'), 'true');
          }
        } else if (game === 'numbers') {
          const choices = page.locator('[data-tutorial="numbers-choices"] button');
          await choices.first().focus();
          await page.keyboard.press('Space');
          await choices.nth(1).focus();
          await page.keyboard.press('Space');
          const operator = page.locator('[data-tutorial="numbers-operators"] button').first();
          assert.ok(await operator.isEnabled());
          const bounds = await operator.boundingBox();
          assert.ok(bounds.width >= 44 && bounds.height >= 44);
        } else if (game === 'trivia') {
          const first = page.locator('[data-tutorial="trivia-options"] button').first();
          await first.focus();
          await page.keyboard.press('Space');
          await first.waitFor();
          await page.waitForFunction(() => document.querySelector('[data-tutorial="trivia-options"] button')?.disabled);
        } else if (game === 'crossword') {
          const first = page.locator('[data-crossword-cell][tabindex="0"]');
          await first.focus();
          await page.keyboard.press('A');
          assert.match(await page.locator('[data-crossword-cell]').allTextContents().then(values => values.join('')), /A/);
          await page.keyboard.press('Tab');
          assert.equal(await page.locator(':focus').getAttribute('data-crossword-cell'), null);
        }
      });
    }

    await check(`Wordle restores elapsed time at ${viewport.width}px`, async () => {
      await goto(page, '/games/wordle');
      await page.getByRole('button', { name: /Daily Puzzle/ }).click();
      await page.getByRole('grid', { name: 'Wordle guesses' }).waitFor();
      await page.waitForFunction(() => Object.keys(localStorage).some(key => key.endsWith(':wordle_daily_5_state')));
      await page.evaluate(() => {
        const [key, current] = Object.keys(localStorage)
          .filter(item => item.endsWith(':wordle_daily_5_state'))
          .map(item => [item, JSON.parse(localStorage.getItem(item))])
          .sort((a, b) => (b[1].startedAt ?? 0) - (a[1].startedAt ?? 0))[0];
        localStorage.setItem(key, JSON.stringify({
          ...current,
          status: 'won',
          elapsedMs: 62000,
          guesses: [{ word: 'CRANE', evaluation: Array(5).fill('correct') }],
        }));
      });
      await goto(page, '/games/wordle');
      await page.getByRole('button', { name: /Daily Puzzle/ }).click();
      const result = page.getByRole('dialog', { name: 'Solved!' });
      await result.getByText('1:02', { exact: true }).waitFor();
      await assertDialogKeyboard(page, result);
    });

    await check(`Connections categories and completion dialog at ${viewport.width}px`, async () => {
      const data = JSON.parse(await readFile(new URL(`../../src/data/all-data/${cairoDate.slice(0, 7)}/connections.json`, import.meta.url)));
      const groups = data[cairoDate].groups;
      await goto(page, '/games/connections');
      for (const group of groups) {
        for (const word of group.words) {
          await page.getByRole('group', { name: 'Connections tiles' }).getByRole('button', { name: word, exact: true }).click();
        }
        await page.getByRole('button', { name: 'Submit', exact: true }).click();
        await page.getByRole('heading', { name: group.category, exact: true }).first().waitFor();
      }
      await assertDialogKeyboard(page, page.getByRole('dialog', { name: 'Puzzle Complete!' }));
      await goto(page, '/games');
      await page.getByRole('link', { name: /Connections.*Daily puzzle completed/i }).waitFor();
    });
    await context.close();
  }
} finally {
  await browser.close();
}

if (problems.length) process.exitCode = 1;
