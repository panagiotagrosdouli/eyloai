import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import handler from '../api/billing.js';

const oldFetch = globalThis.fetch;
const names = ['APP_URL','VERCEL_PROJECT_PRODUCTION_URL','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','SUPABASE_SECRET_KEY','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_PRO_PRICE_ID','STRIPE_FOUNDER_PRICE_ID','EYLO_ENVIRONMENT','EYLO_BILLING_TEST_ENABLED','EYLO_STAGING_SUPABASE_REF','EYLO_STAGING_CONFIRMED_REF'];
const oldEnv = Object.fromEntries(names.map(k => [k, process.env[k]]));
after(() => {
  globalThis.fetch = oldFetch;
  for (const k of names) {
    if (oldEnv[k] === undefined) delete process.env[k];
    else process.env[k] = oldEnv[k];
  }
});
function res() {
  return { headers: {}, statusCode: 200, body: null,
    setHeader(k,v){ this.headers[k]=v; },
    status(n){ this.statusCode=n; return this; },
    json(v){ this.body=v; return this; },
  };
}
test('billing never exposes private responses in caches', async () => {
  const r=res();
  await handler({method:'PUT',headers:{host:'attacker.example'}},r);
  assert.equal(r.statusCode,405);
  assert.equal(r.headers['Cache-Control'],'private, no-store');
});
test('billing rejects attacker Host and constructs Stripe URLs from trusted origin', async () => {
  process.env.APP_URL='https://eylo-preview.example';
  process.env.EYLO_ENVIRONMENT='staging';
  process.env.EYLO_BILLING_TEST_ENABLED='1';
  process.env.EYLO_STAGING_SUPABASE_REF='abcdefghijklmnopqrst';
  process.env.EYLO_STAGING_CONFIRMED_REF='abcdefghijklmnopqrst';
  process.env.VITE_SUPABASE_ANON_KEY='test-public-key';
  process.env.VITE_SUPABASE_URL='https://abcdefghijklmnopqrst.supabase.co';
  process.env.SUPABASE_SECRET_KEY='test-secret-key';
  process.env.STRIPE_SECRET_KEY='sk_test_fixture';
  process.env.STRIPE_WEBHOOK_SECRET='whsec_fixture';
  process.env.STRIPE_PRO_PRICE_ID='price_test_pro';
  process.env.STRIPE_FOUNDER_PRICE_ID='price_test_founder';
  const observed=[];
  globalThis.fetch = async (url,options={}) => {
    observed.push({url:String(url),options});
    if (String(url).endsWith('/auth/v1/user')) return {ok:true,json:async()=>({id:'123e4567-e89b-42d3-a456-426614174000',email:'researcher@example.com'})};
    if (String(url).includes('/billing_entitlements?')) return {ok:true,json:async()=>([])};
    if (String(url).includes('api.stripe.com')) return {ok:true,json:async()=>({url:'https://checkout.stripe.com/test'})};
    throw Error('Unexpected endpoint');
  };
  const r=res();
  await handler({method:'POST',headers:{host:'attacker.example',authorization:'Bearer test-session'},body:{action:'checkout',plan:'pro'}},r);
  assert.equal(r.statusCode,200);
  const stripe=observed.find(v=>v.url.includes('api.stripe.com'));
  assert.ok(stripe);
  assert.match(stripe.options.body.toString(),/eylo-preview.example/);
  assert.equal(stripe.options.body.toString().includes('attacker.example'),false);
});

test('billing refuses malformed authenticated identities and foreign entitlement rows before exposing plan data', async () => {
  const prior = globalThis.fetch;
  try {
    for (const [user, rows, expected, callsExpected] of [
      [{ id: 'invalid' }, [], 401, 1],
      [{ id: '123e4567-e89b-42d3-a456-426614174000' }, [{ user_id: 'foreign', plan: 'founder' }], 500, 2],
    ]) {
      let calls = 0;
      globalThis.fetch = async (url, options) => {
        calls++;
        assert.ok(options.signal instanceof AbortSignal);
        assert.equal(options.cache, 'no-store');
        return Response.json(String(url).endsWith('/auth/v1/user') ? user : rows);
      };
      const r = res();
      await handler({ method: 'GET', headers: { authorization: 'Bearer fixture' } }, r);
      assert.equal(r.statusCode, expected);
      assert.equal(calls, callsExpected);
      assert.equal(r.body.plan, undefined);
    }
  } finally { globalThis.fetch = prior; }
});

test('uncertain or invalid Stripe linkage refuses checkout before sending a Stripe request',async()=>{
 const prior=globalThis.fetch;
 const owner='123e4567-e89b-42d3-a456-426614174000';
 try{
   for(const row of [
     {stripe_customer_id:'cus_fixture',stripe_subscription_id:'sub_fixture',subscription_status:'unknown'},
     {stripe_customer_id:'bad',stripe_subscription_id:null},
     {stripe_customer_id:null,stripe_subscription_id:'sub_fixture',subscription_status:'canceled'},
   ]){
     let calls=0;
     globalThis.fetch=async(url)=>{
       calls++;
       if(String(url).endsWith('/auth/v1/user'))return Response.json({id:owner});
       if(String(url).includes('/billing_entitlements?'))return Response.json([{user_id:owner,plan:'free',...row}]);
       throw Error('Unexpected Stripe call');
     };
     const r=res();
     await handler({method:'POST',headers:{authorization:'Bearer fixture'},body:{action:'checkout',plan:'pro'}},r);
     assert.equal(r.statusCode,409);
     assert.equal(r.body.code,'EXISTING_SUBSCRIPTION');
     assert.equal(calls,2);
   }
 }finally{globalThis.fetch=prior;}
});
