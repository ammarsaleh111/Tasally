import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRepoModule, installStorage, installGlobals } from './harness.mjs';
// Fixed date from the original audit. The original setup erroneously required
// puzzle.solution to exist even when testing that it must be absent.
async function fresh(t) {
  const storage=installStorage(t);
  installGlobals(t,{__tasally:{}});
  t.mock.method(globalThis,'fetch',async()=>{throw new Error('Unexpected network request')});
  const logic=await loadRepoModule('src/app/games/waffle/waffleLogic.js');
  const puzzle=logic.getPuzzleByDate('2026-12-31');
  assert.ok(puzzle && Array.isArray(puzzle.grid),'Fixed puzzle grid is unavailable');
  return {storage,logic,puzzle};
}
test('SEC-001a: saved game does not contain solution',async t=>{
  const {storage,logic,puzzle}=await fresh(t);
  logic.saveGameState(logic.initializeGame(puzzle));
  const saved=Object.entries(storage).filter(([key])=>key.endsWith('waffleGameState'));
  assert.ok(saved.length,'No game state was saved');
  for(const [,raw] of saved)assert.equal(Object.hasOwn(JSON.parse(raw),'solution'),false);
});
test('SEC-001b: client puzzle does not include solution',async t=>{
  const {puzzle}=await fresh(t);
  assert.equal(Object.hasOwn(puzzle,'solution'),false);
});
test('SEC-001c: reloading legacy progress strips the saved solution and retains moves', async t => {
  const { storage, logic, puzzle } = await fresh(t);
  const progress = { ...logic.initializeGame(puzzle), movesUsed: 2 };
  logic.saveGameState(progress);
  const key = Object.keys(storage).find(key => key.endsWith('waffleGameState'));
  storage[key] = JSON.stringify(progress);

  const state = logic.loadGameState();
  assert.equal(state.movesUsed, 2);
  assert.equal(Object.hasOwn(state, 'solution'), false);
  assert.equal(Object.hasOwn(JSON.parse(storage[key]), 'solution'), false);
  assert.deepEqual(logic.restoreDailyGame(puzzle).solution, puzzle.solution);
});
