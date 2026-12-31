import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRepoModule, installGlobals } from './harness.mjs';
const id='11111111-2222-4333-8444-555555555555';
const row={id,displayName:'Test player',displayNameNorm:'test player',userId:null,guestId:'guest-row',lastRenamedAt:null};
function setup(t,cookies={}) {
  installGlobals(t,{__tasally:{session:null,cookies,db:{select:()=>({from:()=>({where:()=>({limit:async()=>[row]})})})}}});
  t.mock.method(globalThis,'fetch',async()=>{throw new Error('Unexpected network request')});
  const old=process.env.NEXTAUTH_SECRET;
  process.env.NEXTAUTH_SECRET='test-only-identity-secret-not-for-production';
  t.after(()=>{if(old===undefined)delete process.env.NEXTAUTH_SECRET;else process.env.NEXTAUTH_SECRET=old});
}
test('SEC-009a: cookie is not the bare identity identifier',async t=>{
  setup(t);
  const api=await loadRepoModule('src/lib/groups/identity.ts');
  const value=/tasally_identity_id=([^;]+)/.exec(api.buildIdentityCookieHeader(id))?.[1];
  assert.ok(value);assert.notEqual(value,id);
});
test('SEC-009b: unsigned cookie cannot resolve to a guest',async t=>{
  setup(t,{ammar_identity_id:id});
  const api=await loadRepoModule('src/lib/groups/identity.ts');
  assert.equal(await api.resolveIdentity(),null);
});
test('SEC-009c: public leaderboard identifier cannot authorize a guest session',async t=>{
  setup(t);
  globalThis.__tasally.db={execute:async()=>[{identity_id:id,total_points:120,total_time_ms:90000,games_played:12,wins:3,display_name:'Test player'}]};
  const api=await loadRepoModule('src/app/api/leaderboards/global/route.ts');
  const res=await api.GET({nextUrl:new URL('http://localhost/api/leaderboards/global?limit=10')});
  assert.equal(res.status,200);
  const rows=(await res.json()).data.leaderboard;
  assert.ok(rows.length);
  const identityApi=await loadRepoModule('src/lib/groups/identity.ts');
  globalThis.__tasally.cookies.ammar_identity_id=rows[0].identityId;
  assert.equal(await identityApi.getIdentityCookie(),null);
});
test('SEC-010: linking an unrelated guest is refused without mutations',async t=>{
  setup(t);
  const guestId='99999999-8888-4777-8666-555555555555',mutations=[];
  globalThis.__tasally.session={user:{id:'fixture-user'}};
  globalThis.__tasally.db={
    query:{guestProfiles:{findFirst:async()=>({id:guestId})}},
    update:table=>({set:values=>({where:async condition=>{mutations.push({table,values,condition});return {rowCount:1}}})}),
    delete:table=>({where:async condition=>{mutations.push({table,condition});return {rowCount:1}}}),
  };
  const api=await loadRepoModule('src/app/api/link-guest/route.ts');
  const res=await api.POST(new Request('http://localhost/api/link-guest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({guestId})}));
  assert.deepEqual({status:res.status,mutations},{status:403,mutations:[]});
});

test('SEC-009d: signed cookie verifies and tampering fails',async t=>{
  setup(t);
  const api=await loadRepoModule('src/lib/groups/identity.ts');
  const value=/tasally_identity_id=([^;]+)/.exec(api.buildIdentityCookieHeader(id))[1];
  globalThis.__tasally.cookies.ammar_identity_id=value;
  assert.equal(await api.getIdentityCookie(),id);
  globalThis.__tasally.cookies.ammar_identity_id=value.replace(id,'99999999-2222-4333-8444-555555555555');
  assert.equal(await api.getIdentityCookie(),null);
});

test('QA-004: a signed legacy cookie is accepted until the replacement is set', async t => {
  setup(t);
  const api = await loadRepoModule('src/lib/groups/identity.ts');
  const value = /tasally_identity_id=([^;]+)/.exec(api.buildIdentityCookieHeader(id))[1];
  globalThis.__tasally.cookies.ammar_identity_id = value;
  assert.deepEqual(await api.getIdentityCookieState(), { id, needsRefresh: true });

  globalThis.__tasally.cookies.tasally_identity_id = value;
  assert.deepEqual(await api.getIdentityCookieState(), { id, needsRefresh: false });
});
