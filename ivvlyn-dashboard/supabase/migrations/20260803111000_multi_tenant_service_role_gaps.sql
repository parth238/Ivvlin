-- Close RLS gap on unused/legacy tables after removing public ALL policies.
-- service_role bypasses RLS anyway; policies keep Data API consistent.

drop policy if exists service_role_all_properties on public.properties;
create policy service_role_all_properties
  on public.properties for all to service_role
  using (true) with check (true);

drop policy if exists service_role_all_team_members on public.team_members;
create policy service_role_all_team_members
  on public.team_members for all to service_role
  using (true) with check (true);

drop policy if exists service_role_all_workflow_errors on public.workflow_errors;
create policy service_role_all_workflow_errors
  on public.workflow_errors for all to service_role
  using (true) with check (true);

drop policy if exists service_role_all_webhook_idempotency on public.webhook_idempotency;
create policy service_role_all_webhook_idempotency
  on public.webhook_idempotency for all to service_role
  using (true) with check (true);
