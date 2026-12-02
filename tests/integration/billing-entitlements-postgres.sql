create or replace function pg_temp.billing_assert(ok boolean, message text)
returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then
    raise exception 'Billing entitlement assertion failed: %', message;
  end if;
end;
$$;

insert into auth.users(id) values
  ('00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000102');

select pg_temp.billing_assert(
  has_function_privilege(
    'service_role',
    'public.apply_billing_entitlement(text,text,bigint,uuid,text,text,text,text,timestamp with time zone)',
    'execute'
  ),
  'service role can apply verified billing webhooks'
);
select pg_temp.billing_assert(
  not has_function_privilege(
    'authenticated',
    'public.apply_billing_entitlement(text,text,bigint,uuid,text,text,text,text,timestamp with time zone)',
    'execute'
  ),
  'authenticated users cannot call the billing entitlement RPC'
);

set role service_role;
select pg_temp.billing_assert(
  public.apply_billing_entitlement(
    'evt_checkout_owner_a', 'checkout.session.completed', 100,
    '00000000-0000-4000-8000-000000000101', 'pro', 'active', 'cus_ownerA', 'sub_ownerA', null
  ),
  'verified checkout establishes the owner/customer/subscription binding'
);

select pg_temp.billing_assert(
  not public.apply_billing_entitlement(
    'evt_wrong_customer', 'customer.subscription.updated', 110,
    '00000000-0000-4000-8000-000000000101', 'free', 'canceled', 'cus_other', 'sub_ownerA', null
  ),
  'lifecycle event with a mismatched customer cannot mutate entitlement'
);
select pg_temp.billing_assert(
  not public.apply_billing_entitlement(
    'evt_second_active_subscription', 'checkout.session.completed', 111,
    '00000000-0000-4000-8000-000000000101', 'founder', 'active', 'cus_ownerA', 'sub_ownerA2', null
  ),
  'a second active subscription cannot replace the bound subscription'
);

do $$
declare blocked boolean := false;
begin
  begin
    perform public.apply_billing_entitlement(
      'evt_owner_b_reuses_a_ids', 'customer.subscription.updated', 112,
      '00000000-0000-4000-8000-000000000102', 'pro', 'active', 'cus_ownerA', 'sub_ownerA', null
    );
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'Unbound subscription owner unexpectedly received an entitlement';
  end if;
end;
$$;
select pg_temp.billing_assert(
  (select count(*) = 0 from public.billing_entitlements
    where user_id = '00000000-0000-4000-8000-000000000102'),
  'another UUID cannot claim an existing customer/subscription'
);
select pg_temp.billing_assert(
  (select count(*) = 0 from public.stripe_webhook_events where event_id = 'evt_owner_b_reuses_a_ids'),
  'unbound events are not marked processed before owner verification'
);

select pg_temp.billing_assert(
  public.apply_billing_entitlement(
    'evt_subscription_update_owner_a', 'customer.subscription.updated', 120,
    '00000000-0000-4000-8000-000000000101', 'founder', 'active', 'cus_ownerA', 'sub_ownerA', null
  ),
  'matching lifecycle events update the already-bound owner'
);
select pg_temp.billing_assert(
  not public.apply_billing_entitlement(
    'evt_subscription_update_owner_a', 'customer.subscription.updated', 120,
    '00000000-0000-4000-8000-000000000101', 'free', 'canceled', 'cus_ownerA', 'sub_ownerA', null
  ),
  'duplicate Stripe event IDs are idempotent'
);
select pg_temp.billing_assert(
  not public.apply_billing_entitlement(
    'evt_stale_subscription_update', 'customer.subscription.updated', 119,
    '00000000-0000-4000-8000-000000000101', 'free', 'canceled', 'cus_ownerA', 'sub_ownerA', null
  ),
  'older lifecycle events cannot override the latest entitlement'
);
select pg_temp.billing_assert(
  (select plan = 'founder' and stripe_subscription_id = 'sub_ownerA'
    from public.billing_entitlements where user_id = '00000000-0000-4000-8000-000000000101'),
  'duplicate and stale deliveries leave the current entitlement unchanged'
);

select pg_temp.billing_assert(
  public.apply_billing_entitlement(
    'evt_subscription_canceled_owner_a', 'customer.subscription.deleted', 130,
    '00000000-0000-4000-8000-000000000101', 'free', 'canceled', 'cus_ownerA', 'sub_ownerA', null
  ),
  'a matching cancellation revokes the existing subscription entitlement'
);
select pg_temp.billing_assert(
  not public.apply_billing_entitlement(
    'evt_stale_checkout_owner_a', 'checkout.session.completed', 129,
    '00000000-0000-4000-8000-000000000101', 'pro', 'active', 'cus_ownerA', 'sub_ownerA', null
  ),
  'an older checkout cannot resurrect a canceled subscription'
);
select pg_temp.billing_assert(
  public.apply_billing_entitlement(
    'evt_checkout_owner_a_next', 'checkout.session.completed', 131,
    '00000000-0000-4000-8000-000000000101', 'pro', 'active', 'cus_ownerA', 'sub_ownerANext', null
  ),
  'a new checkout may establish a replacement after the prior subscription is canceled'
);

do $$
declare blocked boolean := false;
begin
  begin
    perform public.apply_billing_entitlement(
      'evt_unbound_cancel_before_checkout', 'customer.subscription.deleted', 201,
      '00000000-0000-4000-8000-000000000102', 'free', 'canceled', 'cus_ownerB', 'sub_ownerB', null
    );
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'Unbound cancellation was acknowledged before owner binding';
  end if;
end;
$$;
select pg_temp.billing_assert(
  public.apply_billing_entitlement(
    'evt_checkout_owner_b', 'checkout.session.completed', 200,
    '00000000-0000-4000-8000-000000000102', 'pro', 'active', 'cus_ownerB', 'sub_ownerB', null
  ),
  'the second owner can establish their own verified checkout binding'
);
select pg_temp.billing_assert(
  public.apply_billing_entitlement(
    'evt_unbound_cancel_before_checkout', 'customer.subscription.deleted', 201,
    '00000000-0000-4000-8000-000000000102', 'free', 'canceled', 'cus_ownerB', 'sub_ownerB', null
  ),
  'a retried out-of-order cancellation applies only after the checkout owner is anchored'
);
select pg_temp.billing_assert(
  (select plan = 'free' and subscription_status = 'canceled'
    from public.billing_entitlements where user_id = '00000000-0000-4000-8000-000000000102'),
  'out-of-order cancellation converges to the revoked entitlement'
);
reset role;
