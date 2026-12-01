alter table public.orders add column if not exists planner_downloads  integer not null default 0;
alter table public.orders add column if not exists tutorial_downloads integer not null default 0;
