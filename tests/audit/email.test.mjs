import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRepoModule, installGlobals } from './harness.mjs';
const email='qa-fixture@example.test';
function setup(t,configured,existingUser) {
  const keys=['RESEND_API_KEY','AUTH_EMAIL_FROM','AUTH_EMAIL_ORIGIN'];
  const old=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  for(const key of keys)delete process.env[key];
  if(configured)Object.assign(process.env,{RESEND_API_KEY:'fixture-not-real',AUTH_EMAIL_FROM:'accounts@example.test',AUTH_EMAIL_ORIGIN:'https://example.test'});
  t.after(()=>{for(const key of keys){if(old[key]===undefined)delete process.env[key];else process.env[key]=old[key]}});
  const log={inserted:[],transactions:0};
  const tx={
    execute:async()=>[],
    select:()=>({from:()=>({where:()=>({limit:()=>({for:async()=>existingUser?[existingUser]:[]})})})}),
    insert:table=>({values:values=>{
      log.inserted.push({table:table.__table,values});
      const promise=Promise.resolve(values);
      promise.returning=async()=>[{id:'fixture-user',...values}];return promise;
    }}),
    delete:()=>({where:async()=>[]}),
  };
  const db={...tx,transaction:async fn=>{log.transactions++;return fn(tx)}};
  installGlobals(t,{__tasally:{db,cookies:{},session:null}});
  const send=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,'https://api.resend.com/emails');
    assert.deepEqual(JSON.parse(init.body).to,[email]);return Response.json({id:'fixture'});
  });
  return {log,send};
}
function request(path){return new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})})}
for(const [id,path,existingUser] of [
  ['AUTH-001','/api/auth/register',null],
  ['AUTH-002','/api/auth/forgot-password',{id:'fixture-user',email,emailVerified:new Date()}],
]){
  // A missing mail configuration is an operational blocker. Do not turn the
  // historical "must not return 503" assertion into an authentication bypass.
  test(id+'a: unavailable provider fails honestly without issuing credentials',async t=>{
    const {log,send}=setup(t,false,existingUser);
    const api=await loadRepoModule('src/app'+path+'/route.ts');
    const res=await api.POST(request(path));
    assert.equal(res.status,503);assert.equal(log.transactions,0);
    assert.equal(log.inserted.length,0);assert.equal(send.mock.callCount(),0);
    assert.equal(typeof (await res.json()).error,'string');
  });
  test(id+'b control: configured provider issues a hashed verification token',async t=>{
    const {log,send}=setup(t,true,existingUser);
    const api=await loadRepoModule('src/app'+path+'/route.ts');
    const res=await api.POST(request(path));
    assert.equal(res.status,200);assert.equal(send.mock.callCount(),1);
    const token=log.inserted.find(entry=>entry.table==='verification_tokens');
    assert.ok(token);assert.match(token.values.token,/^[a-f0-9]{64}$/);
  });
}
