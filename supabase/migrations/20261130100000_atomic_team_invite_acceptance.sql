-- Accepting an invitation and creating the membership must commit together.
-- The existing membership trigger consumes the accepted invite in this same
-- transaction and prevents a removed member from reusing it later.
create or replace function public.accept_team_invitation(p_invite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitation public.eylo_team_invites%rowtype;
  member_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select i.* into invitation
  from public.eylo_team_invites i
  where i.id = p_invite_id
    and i.recipient_id = auth.uid()
  for update;

  if not found then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;

  if invitation.status = 'joined' then
    select m.id into member_id
    from public.eylo_team_members m
    where m.team_id = invitation.team_id
      and m.user_id = auth.uid();
    if member_id is null then
      raise exception 'Invitation membership receipt is inconsistent' using errcode = '23514';
    end if;
    return jsonb_build_object(
      'status', 'joined', 'invite_id', invitation.id,
      'team_id', invitation.team_id, 'member_id', member_id, 'replayed', true
    );
  end if;

  if invitation.status not in ('pending', 'accepted')
     or invitation.created_date <= now() - interval '7 days' then
    raise exception 'Invitation expired or no longer available' using errcode = '42501';
  end if;

  if not (
    exists (
      select 1 from public.eylo_teams t
      where t.id = invitation.team_id and t.user_id = invitation.user_id
    )
    or exists (
      select 1 from public.eylo_team_members m
      where m.team_id = invitation.team_id
        and m.user_id = invitation.user_id and m.role = 'admin'
    )
  ) then
    raise exception 'Invitation issuer no longer manages this team' using errcode = '42501';
  end if;

  -- A directory search can invite an existing member. Consume that redundant
  -- invite without trying to insert a duplicate membership row.
  select m.id into member_id
  from public.eylo_team_members m
  where m.team_id = invitation.team_id and m.user_id = auth.uid();
  if member_id is not null then
    update public.eylo_team_invites
    set status = 'joined', updated_date = now()
    where id = invitation.id;
    return jsonb_build_object(
      'status', 'joined', 'invite_id', invitation.id,
      'team_id', invitation.team_id, 'member_id', member_id, 'replayed', true
    );
  end if;

  update public.eylo_team_invites
  set status = 'accepted', updated_date = now()
  where id = invitation.id and status in ('pending', 'accepted');

  insert into public.eylo_team_members(team_id, user_id, role)
  values (invitation.team_id, auth.uid(), 'member')
  returning id into member_id;

  if not exists (
    select 1 from public.eylo_team_invites i
    where i.id = invitation.id and i.status = 'joined'
  ) then
    raise exception 'Invitation was not consumed by membership creation' using errcode = '23514';
  end if;

  return jsonb_build_object(
    'status', 'joined', 'invite_id', invitation.id,
    'team_id', invitation.team_id, 'member_id', member_id, 'replayed', false
  );
end;
$$;

revoke all on function public.accept_team_invitation(uuid) from public, anon;
grant execute on function public.accept_team_invitation(uuid) to authenticated;
