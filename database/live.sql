-- Supabase project 2: daily shop, news and match data.
-- Run once in the SQL Editor of the LIVE project.

-- Every skin that can appear in the shop. Change prices or disable items here.
create table public.shop_pool (
  skin_id text primary key,
  price   integer not null check (price >= 0),
  active  boolean not null default true
);

insert into public.shop_pool (skin_id, price) values
  ('hooded', 500), ('mage', 600), ('minion', 500),
  ('cutthroat', 900), ('bonemage', 1000), ('warden', 1500),
  ('kit', 900), ('volt', 1800);

-- Four items picked from the pool. The pick changes by itself at 00:00 UTC, no cron needed.
create function public.get_today_shop()
returns table (skin_id text, price integer, featured boolean, ends_at timestamptz)
language sql stable set search_path = public as $$
  with day as (select (now() at time zone 'utc')::date as today),
  picks as (
    select p.skin_id, p.price, md5(p.skin_id || day.today::text) as roll, day.today
    from shop_pool p, day
    where p.active
    order by roll
    limit 4
  )
  select skin_id, price,
         row_number() over (order by price desc, roll) = 1,
         (today + 1)::timestamp at time zone 'utc'
  from picks
  order by price desc, roll;
$$;

create table public.news (
  id           bigint generated always as identity primary key,
  tag          text not null default 'News',
  title        text not null,
  body         text not null,
  active       boolean not null default true,
  published_at timestamptz not null default now()
);

insert into public.news (title, body) values
  ('Welcome to RENite', 'Pick a skin, set up your party and get ready to drop.');

-- Match results. Written only by a trusted game server (service role).
create table public.matches (
  id         uuid primary key default gen_random_uuid(),
  mode       text not null check (mode in ('solo', 'duo', 'squad', 'creative')),
  region     text not null default 'eu',
  status     text not null default 'waiting' check (status in ('waiting', 'running', 'finished')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at   timestamptz
);

create table public.match_players (
  match_id     uuid not null references public.matches (id) on delete cascade,
  account_id   uuid not null, -- profile id from the accounts project
  username     text not null,
  skin_id      text not null,
  placement    integer check (placement > 0),
  eliminations integer not null default 0,
  damage       integer not null default 0,
  joined_at    timestamptz not null default now(),
  primary key (match_id, account_id)
);
create index match_players_account on public.match_players (account_id, joined_at desc);

alter table public.shop_pool     enable row level security;
alter table public.news          enable row level security;
alter table public.matches       enable row level security;
alter table public.match_players enable row level security;

revoke all on public.shop_pool, public.news, public.matches, public.match_players from anon, authenticated;
grant select on public.shop_pool, public.news, public.matches, public.match_players to anon, authenticated;

create policy "read shop pool" on public.shop_pool for select using (true);
create policy "read published news" on public.news for select using (active and published_at <= now());
create policy "read matches" on public.matches for select using (true);
create policy "read match players" on public.match_players for select using (true);

grant execute on function public.get_today_shop() to anon, authenticated;

-- News and match status update live in the client.
alter publication supabase_realtime add table public.news, public.matches;
