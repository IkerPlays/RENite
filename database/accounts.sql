-- Supabase project 1: accounts, skins and friends.
-- Run once in the SQL Editor of the ACCOUNTS project.

create table public.skins (
  id      text primary key,
  name    text not null,
  rarity  text not null check (rarity in ('common', 'rare', 'epic', 'legendary')),
  starter boolean not null default false
);

insert into public.skins (id, name, rarity, starter) values
  ('knight', 'Sir Ren', 'common', true),
  ('rogue', 'Scout', 'common', true),
  ('barbarian', 'Brute', 'common', true),
  ('hooded', 'Prowler', 'rare', false),
  ('mage', 'Hexa', 'rare', false),
  ('minion', 'Rattles', 'rare', false),
  ('cutthroat', 'Cutthroat', 'epic', false),
  ('bonemage', 'Bonecaller', 'epic', false),
  ('warden', 'Grave Warden', 'legendary', false);

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  equipped_skin text not null default 'knight' references public.skins (id),
  xp            integer not null default 0,
  created_at    timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));

-- Coins live apart from the profile so only their owner can read them.
create table public.wallets (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  coins   integer not null default 1000 check (coins >= 0)
);

create table public.user_skins (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  skin_id     text not null references public.skins (id),
  acquired_at timestamptz not null default now(),
  primary key (user_id, skin_id)
);

create table public.friendships (
  requester  uuid not null references public.profiles (id) on delete cascade,
  addressee  uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index friendships_pair_key on public.friendships (least(requester, addressee), greatest(requester, addressee));

-- Clients can only read. Every change goes through the functions below.
alter table public.skins       enable row level security;
alter table public.profiles    enable row level security;
alter table public.wallets     enable row level security;
alter table public.user_skins  enable row level security;
alter table public.friendships enable row level security;

revoke all on public.skins, public.profiles, public.wallets, public.user_skins, public.friendships from anon, authenticated;
grant select on public.skins to anon, authenticated;
grant select on public.profiles, public.wallets, public.user_skins, public.friendships to authenticated;

create policy "skins are public" on public.skins for select using (true);
create policy "players see profiles" on public.profiles for select to authenticated using (true);
create policy "own wallet" on public.wallets for select to authenticated using (user_id = auth.uid());
create policy "own skins" on public.user_skins for select to authenticated using (user_id = auth.uid());
create policy "own friendships" on public.friendships for select to authenticated
  using (auth.uid() in (requester, addressee));

-- New account: profile, wallet and starter skins.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  wanted text := coalesce(new.raw_user_meta_data ->> 'username', '');
begin
  if wanted !~ '^[A-Za-z0-9_]{3,16}$' then
    wanted := 'Player';
  end if;
  if wanted = 'Player' or exists (select 1 from profiles where lower(username) = lower(wanted)) then
    wanted := wanted || '_' || substr(replace(new.id::text, '-', ''), 1, 3);
  end if;
  if exists (select 1 from profiles where lower(username) = lower(wanted)) then
    wanted := 'P_' || substr(replace(new.id::text, '-', ''), 1, 16);
  end if;
  insert into profiles (id, username) values (new.id, wanted);
  insert into wallets (user_id) values (new.id);
  insert into user_skins (user_id, skin_id) select new.id, id from skins where starter;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.equip_skin(p_skin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from user_skins where user_id = auth.uid() and skin_id = p_skin) then
    raise exception 'You do not own this skin';
  end if;
  update profiles set equipped_skin = p_skin where id = auth.uid();
end $$;

-- Only the buy-item edge function (service role) may call this.
create function public.grant_purchase(p_user uuid, p_skin text, p_price integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_price < 0 then
    raise exception 'Invalid price';
  end if;
  perform 1 from wallets where user_id = p_user for update;
  if exists (select 1 from user_skins where user_id = p_user and skin_id = p_skin) then
    raise exception 'You already own this skin';
  end if;
  update wallets set coins = coins - p_price where user_id = p_user and coins >= p_price;
  if not found then
    raise exception 'Not enough coins';
  end if;
  insert into user_skins (user_id, skin_id) values (p_user, p_skin);
end $$;

create function public.send_friend_request(p_username text) returns void
language plpgsql security definer set search_path = public as $$
declare
  other uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into other from profiles where lower(username) = lower(p_username);
  if other is null then raise exception 'Player not found'; end if;
  if other = auth.uid() then raise exception 'That is you'; end if;
  -- If they already asked us, accept it.
  update friendships set status = 'accepted' where requester = other and addressee = auth.uid();
  if found then return; end if;
  insert into friendships (requester, addressee) values (auth.uid(), other) on conflict do nothing;
end $$;

create function public.respond_friend_request(p_from uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_accept then
    update friendships set status = 'accepted' where requester = p_from and addressee = auth.uid();
  else
    delete from friendships where requester = p_from and addressee = auth.uid() and status = 'pending';
  end if;
end $$;

create function public.remove_friend(p_other uuid) returns void
language sql security definer set search_path = public as $$
  delete from friendships
  where (requester = auth.uid() and addressee = p_other) or (requester = p_other and addressee = auth.uid());
$$;

create function public.list_friends()
returns table (friend_id uuid, username text, equipped_skin text, status text, incoming boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.equipped_skin, f.status, f.addressee = auth.uid()
  from friendships f
  join profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee)
  order by f.status desc, p.username;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.grant_purchase(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.grant_purchase(uuid, text, integer) to service_role;

revoke execute on function public.equip_skin(text), public.send_friend_request(text),
  public.respond_friend_request(uuid, boolean), public.remove_friend(uuid), public.list_friends() from public, anon;
grant execute on function public.equip_skin(text), public.send_friend_request(text),
  public.respond_friend_request(uuid, boolean), public.remove_friend(uuid), public.list_friends() to authenticated;
