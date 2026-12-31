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
test('SEC-001c: reloaded state does not expose solution',async t=>{
  const {logic,puzzle}=await fresh(t);
  logic.saveGameState(logic.initializeGame(puzzle));
  const state=logic.loadGameState();
  assert.ok(state);assert.equal(Object.hasOwn(state,'solution'),false);
});
