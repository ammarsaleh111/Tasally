import test from 'node:test';
import assert from 'node:assert/strict';

// Adapted from the December 31 audit, DATA-001a-d. These are intentionally
// separate from the required green suite until the production defect is fixed.
const seed = {
  tasally_guest_id: '6f1a1f0e-9a1b-4c2d-8e3f-0123456789ab',
  theme: 'dark',
  'tasally:lastReminderSent': '2026-12-31',
  'tasally:guest:anonymous:onboarding': 'done',
  tasally_profile_v1: JSON.stringify({ name: 'A&B / Stars', image: 'https://x.test/a.png' }),
  'tasally:guest:anonymous:waffleGameState': JSON.stringify({ date: '2026-12-31', currentGrid: [['B', 'A', 'I', 'A', 'S']], gameStatus: 'playing' }),
};
class Storage {
  constructor(values) { Object.assign(this, values); }
  getItem(key) { return Object.hasOwn(this, key) ? this[key] : null; }
  setItem(key, value) { this[key] = String(value); }
  removeItem(key) { delete this[key]; }
  snapshot() { return { ...this }; }
}
function install(t) {
  const storage = new Storage(seed);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete globalThis.window;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  });
  return storage;
}
let storageModule;
test('DATA-001a: module import leaves storage untouched after scheduled work', async t => {
  const storage = install(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const before = storage.snapshot();
  storageModule = await import('../../src/utils/secureStorage.js');
  t.mock.timers.tick(1000);
  assert.deepEqual(storage.snapshot(), before);
});
async function sanitizer() {
  storageModule ??= await import('../../src/utils/secureStorage.js');
  return storageModule.sanitizeAllStoredData;
}
test('DATA-001b: explicit sanitizer preserves plain values', async t => {
  const storage = install(t);
  (await sanitizer())();
  for (const key of ['tasally_guest_id', 'theme', 'tasally:lastReminderSent']) {
    assert.equal(storage.getItem(key), seed[key], key);
  }
});
test('DATA-001c: explicit sanitizer preserves profile bytes', async t => {
  const storage = install(t);
  (await sanitizer())();
  assert.equal(storage.getItem('tasally_profile_v1'), seed.tasally_profile_v1);
});
test('DATA-001d: repeated sanitation is idempotent', async t => {
  const storage = install(t);
  const sanitize = await sanitizer();
  sanitize();
  const first = storage.snapshot();
  sanitize();
  assert.deepEqual(storage.snapshot(), first);
  sanitize();
  assert.deepEqual(storage.snapshot(), first);
});
