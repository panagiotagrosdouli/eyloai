-- Add covering indexes for the remaining five foreign keys; retain existing indexes.
create index if not exists eyra_agent_actions_run_user_fk_idx
  on public.eyra_agent_actions (run_id, user_id);
create index if not exists eyra_messages_conversation_user_fk_idx
  on public.eyra_messages (conversation_id, user_id);
create index if not exists grant_applications_saved_opportunity_user_fk_idx
  on public.grant_applications (saved_opportunity_id, user_id);
create index if not exists grant_applications_project_user_fk_idx
  on public.grant_applications (project_id, user_id);
create index if not exists meeting_participants_invited_by_fk_idx
  on public.meeting_participants (invited_by);
