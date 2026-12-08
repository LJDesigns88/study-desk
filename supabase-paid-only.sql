-- Study Desk: only accounts with an active trial or subscription can save
-- material on your server. Run this in Supabase (SQL Editor) AFTER
-- supabase.sql, and only when you are selling (serverAI: true).
-- It protects your storage from accounts that never start a trial.

create or replace function public.has_live_plan(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = uid and s.plan <> 'free' and s.status in ('trialing','active')
      and (s.current_period_end is null or s.current_period_end > now())
  );
$$;

drop policy if exists "own material" on public.material;
create policy "read own material" on public.material
  for select to authenticated using (auth.uid() = user_id);
create policy "delete own material" on public.material
  for delete to authenticated using (auth.uid() = user_id);
create policy "add material on a live plan" on public.material
  for insert to authenticated with check (auth.uid() = user_id and public.has_live_plan(auth.uid()));
create policy "change material on a live plan" on public.material
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id and public.has_live_plan(auth.uid()));
