-- =========================================================
-- Dear Chapters: orders, downloads and payment log
-- Paste into Supabase > SQL Editor > Run (after schema.sql).
-- =========================================================

-- 1. WHICH FILE EACH PRODUCT SENDS -------------------------------------------
-- Upload the planner files to Storage > planners (private), then make sure the
-- file_path below matches each file's name exactly. Edit here any time.
create table if not exists public.product_files (
  product    text not null check (product in ('full', 'trial')),
  edition    text not null default '' check (edition in ('', 'og', 'minimalist', 'coquette', 'luxury')),
  kind       text not null default 'planner' check (kind in ('planner', 'tutorial')),
  file_path  text not null,
  label      text not null,
  primary key (product, edition, kind),
  check (edition <> '')
);

insert into public.product_files (product, edition, kind, file_path, label) values
  ('full', 'og',         'planner',  'DC_Signature_2027_Planner.pdf',   'Dear Chapters 2027 Planner, Signature Edition'),
  ('full', 'og',         'tutorial', 'Tutorial_Signature.pdf',          'Dear Chapters Tutorial, Signature Edition'),
  ('full', 'minimalist', 'planner',  'DC_Minimalist_2027_Planner.pdf',  'Dear Chapters 2027 Planner, Minimalist Edition'),
  ('full', 'minimalist', 'tutorial', 'Tutorial_Minimalist.pdf',         'Dear Chapters Tutorial, Minimalist Edition'),
  ('full', 'coquette',   'planner',  'DC_Coquette_2027_Planner.pdf',    'Dear Chapters 2027 Planner, Coquette Edition'),
  ('full', 'coquette',   'tutorial', 'Tutorial_Coquette.pdf',           'Dear Chapters Tutorial, Coquette Edition'),
  ('full', 'luxury',     'planner',  'DC_Luxury_2027_Planner.pdf',      'Dear Chapters 2027 Planner, Luxury Edition'),
  ('full', 'luxury',     'tutorial', 'Tutorial_Luxury.pdf',             'Dear Chapters Tutorial, Luxury Edition')
on conflict (product, edition, kind) do nothing;
insert into public.product_files (product, edition, kind, file_path, label) values
  ('trial', 'og',         'planner', 'DC_Trial_Signature_2027_Planner.pdf',  'Dear Chapters Trial, Signature Edition'),
  ('trial', 'minimalist', 'planner', 'DC_Trial_Minimalist_2027_Planner.pdf', 'Dear Chapters Trial, Minimalist Edition'),
  ('trial', 'coquette',   'planner', 'DC_Trial_Coquette_2027_Planner.pdf',   'Dear Chapters Trial, Coquette Edition'),
  ('trial', 'luxury',     'planner', 'DC_Trial_Luxury_2027_Planner.pdf',     'Dear Chapters Trial, Luxury Edition'),
  ('trial', 'og',         'tutorial', 'Tutorial_Signature.pdf',  'Dear Chapters Tutorial, Signature Edition'),
  ('trial', 'minimalist', 'tutorial', 'Tutorial_Minimalist.pdf', 'Dear Chapters Tutorial, Minimalist Edition'),
  ('trial', 'coquette',   'tutorial', 'Tutorial_Coquette.pdf',   'Dear Chapters Tutorial, Coquette Edition'),
  ('trial', 'luxury',     'tutorial', 'Tutorial_Luxury.pdf',     'Dear Chapters Tutorial, Luxury Edition')
on conflict (product, edition, kind) do nothing;

-- 2. ORDERS (a paid purchase or a free trial request) ------------------------
create table if not exists public.orders (
  id               uuid primary key default gen_random_uuid(),
  order_number     text not null unique,                 -- sent to Bayarcash (max 30 characters)
  product          text not null check (product in ('full', 'trial')),
  edition          text not null default '' check (edition in ('', 'og', 'minimalist', 'coquette', 'luxury')),
  name             text not null check (char_length(name) between 1 and 150),
  email            text not null check (email = lower(email) and char_length(email) <= 250),
  amount           numeric(10, 2) not null default 0,
  status           text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  download_token   uuid not null default gen_random_uuid(),
  download_count   integer not null default 0,
  planner_downloads  integer not null default 0,
  tutorial_downloads integer not null default 0,
  max_downloads    integer not null default 10,
  bayarcash_ref    text,                                  -- Bayarcash transaction id
  created_at       timestamptz not null default now(),
  paid_at          timestamptz,
  emailed_at       timestamptz,
  check (edition <> '')
);

create unique index if not exists orders_download_token_key on public.orders (download_token);
create index if not exists orders_email_idx on public.orders (email);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
-- one free trial per email address
create unique index if not exists orders_one_trial_per_email on public.orders (email) where product = 'trial';

-- 3. RAW PAYMENT NOTIFICATIONS (for checking and debugging) ------------------
create table if not exists public.payment_events (
  id          bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  verified    boolean not null,
  order_number text,
  payload     jsonb not null
);

-- 4. SECURITY -----------------------------------------------------------------
-- Nobody using the public website key can touch any of this. Only the Supabase
-- functions (which use the private service key) read and write these tables.
alter table public.product_files  enable row level security;
alter table public.orders         enable row level security;
alter table public.payment_events enable row level security;

revoke all on public.product_files  from anon, authenticated;
revoke all on public.orders         from anon, authenticated;
revoke all on public.payment_events from anon, authenticated;

-- The functions use the private service_role key; give it access explicitly.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.orders         to service_role;
grant select, insert, update, delete on public.payment_events to service_role;
grant select, insert, update, delete on public.product_files  to service_role;
grant select, insert, update, delete on public.subscribers    to service_role;

-- 5. PRIVATE FILE STORAGE -----------------------------------------------------
insert into storage.buckets (id, name, public)
values ('planners', 'planners', false)
on conflict (id) do update set public = false;

-- 6. HANDY QUERIES -----------------------------------------------------------
-- Paid orders:      select created_at, email, edition, amount, status from public.orders where product = 'full' order by created_at desc;
-- Free trials:      select created_at, email from public.orders where product = 'trial' order by created_at desc;
-- Not emailed yet:  select * from public.orders where status = 'paid' and emailed_at is null;
