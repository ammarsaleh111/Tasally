import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRepoModule, installStorage, installGlobals } from './harness.mjs';
const identity='11111111-2222-4333-8444-555555555555';
const round={roundId:'round-fixture',endpoint:'/api/results'};
async function setup(t,online) {
  const storage=installStorage(t);
  installGlobals(t,{__tasally:{queue:[]},navigator:{onLine:online}});
  // Use the real resultIdentity helper to compute the scoped storage key.
  const owner=await loadRepoModule('src/utils/resultIdentity.ts');
  storage.setItem(owner.resultIdentityStorageKey(),JSON.stringify(identity));
}
test('PWA-006a: network failure retains result for replay',async t=>{
  await setup(t,true);
  t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('Failed to fetch')});
  const client=await loadRepoModule('src/utils/resultsClient.ts');
  const result=await client.submitResult('wordle',round,{guesses:[]}).then(()=>({threw:false}),()=>({threw:true}));
  assert.equal(globalThis.__tasally.queue.length,1);
  assert.equal(result.threw,false);
});
test('PWA-006b: result submission includes the scoped identity header',async t=>{
  await setup(t,true);let headers;
  t.mock.method(globalThis,'fetch',async(_url,init)=>{headers=new Headers(init?.headers);return Response.json({ok:true})});
  const client=await loadRepoModule('src/utils/resultsClient.ts');
  await client.submitResult('wordle',round,{guesses:[]});
  assert.equal(headers?.get('x-tasally-identity'),identity);
});
test('PWA-006c control: offline helper queues one request',async t=>{
  await setup(t,false);
  t.mock.method(globalThis,'fetch',async()=>{throw new Error('Offline fast path must not fetch')});
  const client=await loadRepoModule('src/utils/fetchOrQueue.ts');
  const result=await client.fetchOrQueue('/api/results','POST',{gameKey:'wordle'});
  assert.equal(result.queued,true);assert.equal(globalThis.__tasally.queue.length,1);
  assert.equal(new Headers(globalThis.__tasally.queue[0].headers).get('x-tasally-identity'),identity);
});

test('PWA-005: permanent validation failure is not queued',async t=>{
  await setup(t,true);
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:'invalid'},{status:422}));
  const client=await loadRepoModule('src/utils/resultsClient.ts');
  await assert.rejects(client.submitResult('wordle',round,{}));
  assert.equal(globalThis.__tasally.queue.length,0);
});
test('PWA-006: account switch refuses submission',async t=>{
  await setup(t,true);
  const send=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true}));
  const client=await loadRepoModule('src/utils/resultsClient.ts');
  await assert.rejects(client.submitResult('wordle',{...round,ownerId:'another-player'},{}));
  assert.equal(send.mock.callCount(),0);
});
