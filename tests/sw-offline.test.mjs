import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const swSource = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

test('The fetch listener persists only opted-in results when offline', async () => {
  const handlers = new Map();
  const entries = [];
  const indexedDB = {
    open() {
      const open = {
        result: {
          transaction() {
            const transaction = {
              objectStore: () => ({
                getAll() {
                  const read = { result: [...entries] };
                  queueMicrotask(() => {
                    read.onsuccess();
                    transaction.oncomplete();
                  });
                  return read;
                },
                add(entry) { entries.push(entry); },
              }),
            };
            return transaction;
          },
        },
      };
      queueMicrotask(() => open.onsuccess());
      return open;
    },
  };
  const context = vm.createContext({
    URL, Response, indexedDB,
    self: {
      location: { href: 'https://example.test/sw.js', origin: 'https://example.test' },
      addEventListener(name, handler) { handlers.set(name, handler); },
      registration: {},
    },
    fetch: async () => { throw new TypeError('Offline'); },
  });
  vm.runInContext(swSource, context);

  function post(path, identity) {
    let response;
    const request = new Request(`https://example.test${path}`, {
      method: 'POST',
      headers: identity ? { 'x-tasally-identity': identity } : {},
      body: '{"gameKey":"wordle"}',
    });
    handlers.get('fetch')({ request, respondWith(value) { response = value; } });
    return response;
  }

  assert.equal(post('/api/account/delete', 'player'), undefined);
  assert.equal(post('/api/results'), undefined);
  assert.equal((await post('/api/results', 'player')).status, 202);
  assert.equal((await post('/api/results', 'player')).status, 202);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].headers['x-tasally-identity'], 'player');
});

test('Only a same-origin tab can activate a waiting worker early', async () => {
  let activate;
  let activated = 0;
  const context = vm.createContext({
    URL,
    self: {
      location: { href: 'https://example.test/sw.js' },
      addEventListener(name, handler) { if (name === 'message') activate = handler; },
      async skipWaiting() { activated++; },
    },
  });
  vm.runInContext(swSource, context);
  for (const origin of ['https://other.test', 'https://example.test']) {
    let completion;
    activate({
      source: { url: origin },
      data: { type: 'SKIP_WAITING' },
      waitUntil(value) { completion = value; },
    });
    await completion;
  }
  assert.equal(activated, 1);
});

test('Service Worker replays only requests owned by the active identity', async () => {
  const activeIdentity = 'current-player';
  const endpoint = 'https://example.test/api/results';
  const entries = [
    { id: 1, url: endpoint, headers: {} },
    { id: 2, url: endpoint, headers: { 'x-tasally-identity': 'other-player' } },
    { id: 3, url: endpoint, headers: { 'x-tasally-identity': activeIdentity } },
  ];
  const sent = [];
  const deleted = [];
  let currentIdentity = null;
  const context = vm.createContext({
    URL,
    self: { location: { href: 'https://example.test/sw.js' }, addEventListener() {} },
    fetch: async (url, options) => {
      if (url === '/api/identity/me') {
        return { ok: true, json: async () => ({ data: { identity: currentIdentity } }) };
      }
      sent.push(options.headers['x-tasally-identity']);
      return { ok: true };
    },
  });
  vm.runInContext(swSource, context);
  context.openSWDB = async () => ({
    transaction: () => ({
      objectStore: () => ({
        getAll() {
          const request = { result: entries };
          queueMicrotask(() => request.onsuccess());
          return request;
        },
      }),
    }),
  });
  context.deleteFailedRequest = async (id) => deleted.push(id);

  await context.replayFailedRequests();
  assert.deepEqual(sent, []);
  assert.deepEqual(deleted, []);
  currentIdentity = { id: activeIdentity };
  await context.replayFailedRequests();
  assert.deepEqual(sent, [activeIdentity]);
  assert.deepEqual(deleted, [3]);
});

test('a stalled navigation uses its own cached public page and keeps the refresh alive', async () => {
  const url = new URL('https://example.test/games');
  const cached = new Response('public games');
  let finishFetch;
  let background;
  const context = vm.createContext({
    URL, Response,
    self: { location: { href: 'https://example.test/sw.js?v=new' }, addEventListener() {} },
    fetch: () => new Promise(resolve => { finishFetch = resolve; }),
    caches: { open: async name => {
      assert.equal(name, 'tasally-pages-new');
      return { match: async request => request === url ? cached : null };
    } },
    setTimeout: callback => setTimeout(callback, 0),
    clearTimeout,
  });
  vm.runInContext(swSource, context);
  const response = await context.networkFirstNavigation(url, url, { waitUntil(promise) { background = promise; } });
  assert.equal(response, cached);
  finishFetch(new Response(null, { status: 204 }));
  await background;
});

test('Waffle stays available offline while member pages and crossword data need fresh access checks', () => {
  const context = vm.createContext({
    URL,
    self: { location: { href: 'https://example.test/sw.js' }, addEventListener() {} },
  });
  vm.runInContext(swSource, context);
  const url = path => new URL(path, 'https://example.test');
  assert.equal(context.isCacheablePage(url('/games/waffle')), true);
  for (const path of ['/groups', '/games/spelling', '/games/strands', '/games/crossword']) {
    assert.equal(context.isCacheablePage(url(path)), false, path);
  }
  assert.equal(context.isCacheableApiRequest(url('/api/crossword/daily')), false);
});
