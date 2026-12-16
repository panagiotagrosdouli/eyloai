import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPlan, readBillingCapability, requireBillingStatus, requireStripeRedirect, subscriptionControls, checkoutReturnNotice } from '../src/lib/billing-contract.mjs';

const status = { plan:'free', subscription_status:'active', billing_configured:true, can_manage_subscription:false, checkout_blocked:false };
test('only explicit boolean billing availability can enable early access', () => {
  assert.equal(readBillingCapability({billing:false}),false);
  assert.equal(readBillingCapability({billing:true}),true);
  for (const value of [null, {}, {billing:'false'}, {billing:0}]) assert.throws(()=>readBillingCapability(value));
});
test('malformed entitlement receipts cannot bypass paid plan gates', () => {
  assert.equal(requireBillingStatus(status),status);
  for (const value of [null, {}, {...status,billing_configured:undefined}, {...status,plan:'constructor'}, {...status,checkout_blocked:null}]) assert.throws(()=>requireBillingStatus(value));
  assert.equal(hasPlan('pro','free'),true);
  assert.equal(hasPlan('founder','constructor'),false);
  assert.equal(hasPlan('constructor','free'),false);
  assert.equal(hasPlan('free','pro'),false);
});
test('Stripe redirects are confined to the correct hosted origin', () => {
  assert.equal(requireStripeRedirect('https://checkout.stripe.com/c/pay/cs_test_fixture','checkout'),'https://checkout.stripe.com/c/pay/cs_test_fixture');
  assert.equal(requireStripeRedirect('https://billing.stripe.com/p/session/fixture','portal'),'https://billing.stripe.com/p/session/fixture');
  for (const value of ['https://checkout.stripe.com.evil.example/a','https://checkout.stripe.com@evil.example/a','http://checkout.stripe.com/a','//checkout.stripe.com/a','https://checkout.stripe.com/','https://checkout.stripe.com/a\\b','https://checkout.stripe.com/a\nb',null]) assert.throws(()=>requireStripeRedirect(value,'checkout'));
  assert.throws(()=>requireStripeRedirect('https://checkout.stripe.com/test','portal'));
});
test('a downgraded or overdue subscription can still be managed without opening another checkout', () => {
  for (const subscription_status of ['active','trialing','past_due','unpaid','incomplete','paused']) {
    assert.deepEqual(subscriptionControls({plan:'free',stripe_customer_id:'cus_fixture',stripe_subscription_id:'sub_fixture',subscription_status}),{can_manage_subscription:true,checkout_blocked:true});
  }
  assert.deepEqual(subscriptionControls({stripe_customer_id:'cus_fixture',stripe_subscription_id:'sub_fixture',subscription_status:'canceled'}),{can_manage_subscription:true,checkout_blocked:false});
  assert.deepEqual(subscriptionControls({}),{can_manage_subscription:false,checkout_blocked:false});
});
test('checkout return query never grants or certifies payment', () => {
  assert.match(checkoutReturnNotice('success',status),/not proof/);
  assert.match(checkoutReturnNotice('success',{...status,plan:'pro'}),/does not verify a specific Checkout Session/);
  assert.match(checkoutReturnNotice('success',{...status,plan:'pro',billing_configured:false}),/not proof/);
  assert.equal(checkoutReturnNotice('unknown',status),'');
});

test('unknown subscription state and malformed existing Stripe bindings block another checkout',()=>{
 for(const subscription_status of [undefined,null,'','unknown','future_provider_status','CANCELED']){
   assert.deepEqual(subscriptionControls({stripe_customer_id:'cus_fixture',stripe_subscription_id:'sub_fixture',subscription_status}),{can_manage_subscription:true,checkout_blocked:true});
 }
 for(const entitlement of [
   {stripe_customer_id:'bad'},
   {stripe_customer_id:42},
   {stripe_subscription_id:'sub_fixture',subscription_status:'canceled'},
   {stripe_customer_id:'cus_fixture',stripe_subscription_id:'bad',subscription_status:'canceled'},
 ])assert.equal(subscriptionControls(entitlement).checkout_blocked,true);
 assert.deepEqual(subscriptionControls({stripe_customer_id:'cus_fixture',stripe_subscription_id:'sub_fixture',subscription_status:'incomplete_expired'}),{can_manage_subscription:true,checkout_blocked:false});
 assert.deepEqual(subscriptionControls({stripe_customer_id:'cus_fixture'}),{can_manage_subscription:true,checkout_blocked:false});
});
