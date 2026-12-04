-- Tareas, v0.44.0: deleting a person from Equipo at once (Enric, 1 December).
--
-- Until now a person whose access was removed stayed in the list of Equipo for 30 days, and only then send-reminders deleted their
-- files, rows and account (tareas_team_to_remove and tareas_team_remove of 0013). Now the admin can do it at once:
--   * someone who never signed in (no account linked, so no data): the invitation goes at once, whether the access was removed or not;
--   * someone who signed in: only once their access is removed. The 30 days are brought forward (revoked moves back 30 days and
--     1 second) and the next runs of send-reminders, a minute or two later, delete the files and then the rows and the account, as at
--     30 days. Inviting the email again is refused until that ends (tareas_team_removing), as for anyone past the 30 days.
-- Never the admin. Written to team_log: 'deleted' for an invitation, 'delete_requested' with the real date of the removal otherwise.
-- Returns 'deleted', 'removing' or 'gone' (no such member: deleted already, from another device, say).
--
-- No statement of this file removes an object of the database or a row. Safe to run more than once. Run after 0020_shared_comment_upsert.sql.

create or replace function public.tareas_team_delete(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.team_members;
begin
  if public.tareas_team_role(auth.uid()) is distinct from 'admin' then
    raise exception 'tareas_team_admin_only' using errcode = '42501';
  end if;
  select * into m from public.team_members t where t.id = p_id for update;
  if not found then
    return 'gone';
  end if;
  if m.role = 'admin' or m.user_id = auth.uid() then
    raise exception 'tareas_team_not_removable' using errcode = '42501';
  end if;
  if m.user_id is null then
    delete from public.team_members t where t.id = m.id;
    insert into public.team_log (event, detail)
      values ('deleted', jsonb_build_object('member', m.id, 'invited', m.invited, 'revoked', m.revoked));
    return 'deleted';
  end if;
  if m.revoked is null then
    raise exception 'tareas_team_active' using errcode = '42501';
  end if;
  if m.revoked >= now() - interval '30 days' then
    update public.team_members t set revoked = now() - interval '30 days 1 second' where t.id = m.id;
    insert into public.team_log (event, detail)
      values ('delete_requested', jsonb_build_object('member', m.id, 'user_id', m.user_id, 'revoked', m.revoked));
  end if;
  return 'removing';
end;
$$;

revoke all on function public.tareas_team_delete(uuid) from public, anon;
grant execute on function public.tareas_team_delete(uuid) to authenticated;

notify pgrst, 'reload schema';
