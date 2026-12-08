-- Study Desk: run this once in your Supabase project (SQL editor, New query, paste, Run).
-- It makes two tables and locks each row to the account that owns it.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  state jsonb,
  api_key text,
  model text,
  updated_at timestamptz default now()
);

create table if not exists public.material (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id text,
  file_id text,
  name text,
  page integer default 0,
  idx integer default 0,
  text text
);
create index if not exists material_user_file on public.material (user_id, file_id);

alter table public.profiles enable row level security;
alter table public.material enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own material" on public.material;
create policy "own material" on public.material
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Optional, for the AI proxy in README part C: counts calls per person per day.
create table if not exists public.usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  primary key (user_id, day)
);
alter table public.usage enable row level security;
-- No policies: only the server function (service role) reads or writes it.

-- Plans, for paid subscriptions later. One row per person who pays.
-- People can READ their own row. Nobody can write it from the website:
-- only the server (a payment webhook using the service role) sets it,
-- so nobody can give themselves a paid plan.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free',          -- 'free', 'plus', ...
  status text not null default 'active',      -- 'active', 'past_due', 'canceled'
  current_period_end timestamptz,
  provider_customer_id text,                  -- e.g. the Stripe customer id
  updated_at timestamptz default now()
);
alter table public.subscriptions enable row level security;
drop policy if exists "read own subscription" on public.subscriptions;
create policy "read own subscription" on public.subscriptions
  for select to authenticated using (auth.uid() = user_id);


-- Added for subscriptions with a free trial (safe to run again).
alter table public.subscriptions add column if not exists trial_end timestamptz;
alter table public.subscriptions add column if not exists used_trial boolean not null default false;
alter table public.subscriptions add column if not exists stripe_subscription_id text;
alter table public.usage add column if not exists premium_calls integer not null default 0;
