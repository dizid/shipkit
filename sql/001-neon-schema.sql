-- LaunchPilot schema for Neon (T-0951, 2026-12-18).
-- Replaces the deleted Supabase project aajllpghqmeulnvlruaj (its schema was
-- never saved in the repo; rebuilt from the queries in src/ and netlify/).
--
-- Who reads what:
-- - Browser (Neon Data API, role "authenticated", JWT from Neon Auth):
--   projects, project_data, task_form_data, task_saved_items (own rows, read+write),
--   subscriptions and ai_usage (own rows, read only).
-- - Netlify functions (DATABASE_URL, table owner, bypasses RLS):
--   subscriptions/payments (Stripe webhook), ai_usage (claude-proxy), waitlist.
-- - Role "anonymous": nothing.
--
-- auth.uid() comes from Neon's Data API setup (pg_session_jwt) and returns the
-- signed-in user's id as uuid, like Supabase's auth.uid().

begin;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  description text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_user_id_idx on public.projects (user_id, created_at desc);

-- Key/value store per project (settings, etc.)
create table if not exists public.project_data (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  key text not null,
  value jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, key)
);

create table if not exists public.task_form_data (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  task_id text not null,
  field_name text not null,
  field_value jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, task_id, field_name)
);

create table if not exists public.task_saved_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  task_id text not null,
  item_data jsonb not null,
  item_order integer not null default 0,
  saved_at timestamptz not null default now()
);
create index if not exists task_saved_items_project_task_idx on public.task_saved_items (project_id, task_id, item_order);

-- One row per user per app; written only by the Stripe webhook.
-- current_period_end default: one-time purchases leave it unset (see stripe-webhook.cjs).
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  app text not null default 'launchpilot',
  tier text not null default 'free' check (tier in ('free', 'launcher', 'pro')),
  status text not null default 'active',
  purchase_type text check (purchase_type in ('one_time', 'subscription')),
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz not null default (now() + interval '1 month'),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, app)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  amount numeric(10, 2) not null,
  status text not null,
  provider text not null default 'stripe',
  provider_payment_id text unique,
  payment_type text not null check (payment_type in ('one_time', 'subscription')),
  metadata jsonb,
  created_at timestamptz not null default now()
);
create index if not exists payments_user_id_idx on public.payments (user_id);

-- One row per answered AI call; counted for the quota (netlify/functions/utils/aiQuota.cjs).
create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  app text not null default 'launchpilot',
  task_id text,
  model text,
  tokens_input integer not null default 0,
  tokens_output integer not null default 0,
  cost_estimate numeric(10, 4) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_user_app_created_idx on public.ai_usage (user_id, app, created_at);
create index if not exists ai_usage_app_created_idx on public.ai_usage (app, created_at);

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  source text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  created_at timestamptz not null default now()
);

-- Row level security: on for every table. Tables without a policy for a role
-- are closed to that role (server functions connect as the owner).
alter table public.projects enable row level security;
alter table public.project_data enable row level security;
alter table public.task_form_data enable row level security;
alter table public.task_saved_items enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.ai_usage enable row level security;
alter table public.waitlist enable row level security;

-- Projects: own rows only.
drop policy if exists projects_own on public.projects;
create policy projects_own on public.projects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Child tables: rows of projects the user owns.
drop policy if exists project_data_own on public.project_data;
create policy project_data_own on public.project_data
  for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));

drop policy if exists task_form_data_own on public.task_form_data;
create policy task_form_data_own on public.task_form_data
  for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));

drop policy if exists task_saved_items_own on public.task_saved_items;
create policy task_saved_items_own on public.task_saved_items
  for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));

-- Read-only for the owner (writes come from server functions).
drop policy if exists subscriptions_read_own on public.subscriptions;
create policy subscriptions_read_own on public.subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists ai_usage_read_own on public.ai_usage;
create policy ai_usage_read_own on public.ai_usage
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Grants (the Data API was provisioned without default grants).
revoke all on public.projects, public.project_data, public.task_form_data, public.task_saved_items,
  public.subscriptions, public.payments, public.ai_usage, public.waitlist from anonymous, authenticated;
grant select, insert, update, delete on public.projects, public.project_data,
  public.task_form_data, public.task_saved_items to authenticated;
grant select on public.subscriptions, public.ai_usage to authenticated;

commit;
