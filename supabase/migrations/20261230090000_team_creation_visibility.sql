-- INSERT ... RETURNING evaluates teams_read before the new row is visible to
-- private.eylo_team_member(), so creating a team was rejected. Let the owner
-- match directly on the row; member and invitee access is unchanged.
alter policy teams_read on public.eylo_teams using (
  user_id = (select auth.uid())
  or private.eylo_team_member(id)
  or exists (
    select 1 from public.eylo_team_invites i
    where i.team_id = eylo_teams.id
      and i.recipient_id = (select auth.uid())
      and i.status = 'pending'
  )
);
