import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { checkoutUrl, transactionMessage, verified } from "../src/lib/billing/paymob";

test("Paymob checkout uses the Egyptian origin and preserves encoded tokens", () => {
  const url = new URL(checkoutUrl("pk+a","secret&b"));
  assert.equal(url.origin, "https://eg.checkout.paymob.com");
  assert.equal(url.searchParams.get("clientSecret"), "secret&b");
});

test("transaction notification uses Paymob's documented field order", () => {
  const message = transactionMessage({amount_cents:3300,created_at:"date",currency:"EGP",error_occured:false,
    has_parent_transaction:false,id:1,integration_id:2,is_3d_secure:true,is_auth:false,is_capture:false,
    is_refunded:false,is_standalone_payment:true,is_voided:false,order:{id:3},owner:4,pending:false,
    source_data:{pan:"1234",sub_type:"Visa",type:"card"},success:true});
  assert.equal(message,"3300dateEGPfalsefalse12truefalsefalsefalsetruefalse34false1234Visacardtrue");
  const signature=createHmac("sha512","test").update(message).digest("hex");
  assert.ok(verified(message,signature,"test"));
  assert.equal(verified(message,"","test"),false);
  assert.equal(verified(message,signature,"other"),false);
});

// Supply a migrated, disposable PostgreSQL database for this integration check.
test("verified provider records drive access through renewal, replay, expiry and refund", {
  skip: !process.env.TASALLY_TEST_DATABASE_URL,
}, async t => {
  process.env.DATABASE_URL=process.env.TASALLY_TEST_DATABASE_URL;
  const {sql_client:db}=await import("../src/db");
  const {billingAccount}=await import("../src/lib/billing/store");
  const {reconcile}=await import("../src/lib/billing/reconcile");
  const {POST}=await import("../src/app/api/billing/paymob/route");
  const user=randomUUID();
  await db`INSERT INTO users(id) VALUES(${user})`;
  t.after(async()=>{await db`DELETE FROM users WHERE id=${user}`;await db.end();});
  await db`INSERT INTO billing_orders(user_id,provider_order) VALUES(${user},'320')`;
  const settings={secret:"secret",publicKey:"public",apiKey:"api",hmac:"test",integration:11,plan:12,site:"https://example.org"};
  Object.assign(process.env,{PAYMOB_SECRET_KEY:"secret",PAYMOB_PUBLIC_KEY:"public",PAYMOB_API_KEY:"api",
    PAYMOB_HMAC_SECRET:"test",PAYMOB_INTEGRATION_ID:"11",PAYMOB_SUBSCRIPTION_PLAN_ID:"12",SITE_URL:settings.site});
  const daysAgo=(n:number)=>new Date(Date.now()-n*86400000).toISOString();
  const first={id:100,order:{id:320},amount_cents:3300,currency:"EGP",integration_id:11,success:true,pending:false,is_auth:false,is_refunded:false,is_voided:false,created_at:daysAgo(31)};
  const renewal={...first,id:101,order:{id:321},created_at:daysAgo(1)};
  const sub={id:20,plan_id:12,initial_transaction:100,amount_cents:3300,state:"active",frequency:30};
  let latest=100;
  t.mock.method(globalThis,"fetch",async (input:string)=>{
    const url=new URL(input);
    const replies:Record<string,unknown>={
      "/api/auth/tokens":{token:"fixture"}, "/api/acceptance/subscriptions/20":sub,
      "/api/acceptance/subscriptions/20/last-transaction":{id:latest},
      "/api/acceptance/transactions/100":first,"/api/acceptance/transactions/101":renewal,
      "/api/acceptance/subscriptions/":[sub],
    };
    assert.equal(url.hostname,"accept.paymob.com");
    assert.ok(replies[url.pathname],url.pathname);
    return Response.json(replies[url.pathname]);
  });
  const hook=(hmac:string)=>POST(new Request("https://example.org/api/billing/paymob", {
    method:"POST",body:JSON.stringify({trigger_type:"Successful Transaction",subscription_data:{id:20},hmac})}));
  assert.equal((await hook("bad")).status,400);
  await reconcile(settings,20);
  assert.equal((await billingAccount(user)).inGrace,true);
  latest=101;renewal.success=false;sub.state="suspended";
  await reconcile(settings,20);
  assert.equal((await billingAccount(user)).recovery,true);
  assert.equal((await billingAccount(user)).active,true);
  await db`UPDATE billing_payments SET paid_until = now() - interval '4 days' WHERE transaction_id='100'`;
  assert.equal((await billingAccount(user)).active,false);
  renewal.success=true;sub.state="active";
  const signature=createHmac("sha512","test").update("Successful Transactionfor20").digest("hex");
  assert.equal((await hook(signature)).status,200);
  assert.equal((await billingAccount(user)).active,true);
  await reconcile(settings,undefined,101);
  assert.equal((await db`SELECT transaction_id FROM billing_payments p JOIN billing_orders o ON o.id=p.order_id WHERE o.user_id=${user}`).length,2);
  sub.state="canceled";await reconcile(settings,20);
  assert.equal((await billingAccount(user)).renewable,null);
  assert.equal((await billingAccount(user)).active,true);
  renewal.is_refunded=true;await reconcile(settings,20);
  assert.equal((await billingAccount(user)).active,false);
  renewal.is_refunded=false;await reconcile(settings,20);
  assert.equal((await billingAccount(user)).active,false);
});
