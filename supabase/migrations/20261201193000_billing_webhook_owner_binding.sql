-- Bind subscription lifecycle events to the customer and subscription first
-- established by an authenticated, paid Checkout Session. Disposable replay
-- only until migration history and an isolated staging target are approved.
create or replace function public.apply_billing_entitlement(
  p_event_id text,
  p_event_type text,
  p_event_created_at bigint,
  p_user_id uuid,
  p_plan text,
  p_subscription_status text,
  p_stripe_customer_id text default null,
  p_stripe_subscription_id text default null,
  p_subscription_renewal_at timestamptz default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_entitlement public.billing_entitlements%rowtype;
  inserted_events integer;
  affected_rows integer;
  is_checkout boolean;
  is_subscription_event boolean;
begin
  if p_event_id is null or btrim(p_event_id) = ''
    or p_user_id is null
    or p_event_created_at is null or p_event_created_at < 0
    or p_event_type is null
    or p_plan is null
    or p_subscription_status is null
    or p_plan not in ('free', 'pro', 'founder')
    or p_subscription_status not in (
      'incomplete', 'incomplete_expired', 'trialing', 'active',
      'past_due', 'canceled', 'unpaid', 'paused'
    )
    or p_stripe_customer_id is null
    or p_stripe_customer_id !~ '^cus_[A-Za-z0-9]+$'
    or p_stripe_subscription_id is null
    or p_stripe_subscription_id !~ '^sub_[A-Za-z0-9]+$' then
    raise exception 'Invalid billing entitlement event';
  end if;

  is_checkout := p_event_type in (
    'checkout.session.completed',
    'checkout.session.async_payment_succeeded'
  );
  is_subscription_event := p_event_type in (
    'customer.subscription.created',
    'customer.subscription.updated',
    'customer.subscription.deleted'
  );

  if is_checkout then
    if p_plan not in ('pro', 'founder') or p_subscription_status <> 'active' then
      return false;
    end if;

    select * into current_entitlement
      from public.billing_entitlements
     where user_id = p_user_id
     for update;

    if found then
      if p_event_created_at < current_entitlement.last_stripe_event_created_at then
        return false;
      end if;
      if current_entitlement.stripe_customer_id is not null
        and current_entitlement.stripe_customer_id <> p_stripe_customer_id then
        return false;
      end if;
      if current_entitlement.stripe_subscription_id is not null
        and current_entitlement.subscription_status in (
          'incomplete', 'trialing', 'active', 'past_due', 'unpaid', 'paused'
        )
        and current_entitlement.stripe_subscription_id <> p_stripe_subscription_id then
        return false;
      end if;
    end if;
  elsif is_subscription_event then
    if p_subscription_status not in ('active', 'trialing') and p_plan <> 'free' then
      return false;
    end if;

    select * into current_entitlement
      from public.billing_entitlements
     where user_id = p_user_id
     for update;

    -- Stripe may deliver subscription.created/updated before the Checkout
    -- Session event. Retry it so the authenticated Checkout event can first
    -- anchor the owner/customer/subscription tuple. Never let metadata alone
    -- establish ownership.
    if not found then
      raise exception 'Subscription event is not bound to a Checkout owner';
    end if;
    if current_entitlement.stripe_customer_id is distinct from p_stripe_customer_id then
      return false;
    end if;
    if current_entitlement.stripe_subscription_id is distinct from p_stripe_subscription_id then
      if current_entitlement.subscription_status in ('canceled', 'incomplete_expired')
        and p_event_created_at > current_entitlement.last_stripe_event_created_at then
        raise exception 'New subscription event awaits Checkout owner binding';
      end if;
      return false;
    end if;
    if p_event_created_at < current_entitlement.last_stripe_event_created_at then
      return false;
    end if;
  else
    return false;
  end if;

  insert into public.stripe_webhook_events(event_id, event_type, event_created_at)
  values (p_event_id, p_event_type, p_event_created_at)
  on conflict (event_id) do nothing;
  get diagnostics inserted_events = row_count;
  if inserted_events = 0 then
    return false;
  end if;

  insert into public.billing_entitlements (
    user_id,
    plan,
    subscription_status,
    stripe_customer_id,
    stripe_subscription_id,
    subscription_renewal_at,
    last_stripe_event_created_at,
    last_stripe_event_id,
    updated_at
  ) values (
    p_user_id,
    p_plan,
    p_subscription_status,
    p_stripe_customer_id,
    p_stripe_subscription_id,
    p_subscription_renewal_at,
    p_event_created_at,
    p_event_id,
    now()
  )
  on conflict (user_id) do update set
    plan = excluded.plan,
    subscription_status = excluded.subscription_status,
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id,
    subscription_renewal_at = excluded.subscription_renewal_at,
    last_stripe_event_created_at = excluded.last_stripe_event_created_at,
    last_stripe_event_id = excluded.last_stripe_event_id,
    updated_at = now()
  where excluded.last_stripe_event_created_at
      >= public.billing_entitlements.last_stripe_event_created_at
    and (
      (is_checkout
        and (public.billing_entitlements.stripe_customer_id is null
          or public.billing_entitlements.stripe_customer_id = excluded.stripe_customer_id)
        and (public.billing_entitlements.stripe_subscription_id is null
          or public.billing_entitlements.subscription_status not in (
            'incomplete', 'trialing', 'active', 'past_due', 'unpaid', 'paused'
          )
          or public.billing_entitlements.stripe_subscription_id = excluded.stripe_subscription_id))
      or (is_subscription_event
        and public.billing_entitlements.stripe_customer_id = excluded.stripe_customer_id
        and public.billing_entitlements.stripe_subscription_id = excluded.stripe_subscription_id)
    );

  get diagnostics affected_rows = row_count;
  return affected_rows = 1;
exception
  when unique_violation then
    -- A customer or subscription already belongs to another entitlement row.
    -- Roll back the event log insert as well as the attempted entitlement write.
    return false;
end;
$$;

revoke all on function public.apply_billing_entitlement(
  text, text, bigint, uuid, text, text, text, text, timestamptz
) from public, anon, authenticated;
grant execute on function public.apply_billing_entitlement(
  text, text, bigint, uuid, text, text, text, text, timestamptz
) to service_role;
