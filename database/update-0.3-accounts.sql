-- Update for projects created with v0.2. Run once in the ACCOUNTS project.
insert into public.skins (id, name, rarity, starter) values
  ('ren', 'Ren', 'legendary', true),
  ('kit', 'Kit', 'epic', false),
  ('volt', 'Volt', 'legendary', false)
on conflict (id) do nothing;

alter table public.profiles alter column equipped_skin set default 'ren';

-- Existing players receive the new starter skin.
insert into public.user_skins (user_id, skin_id)
select id, 'ren' from public.profiles
on conflict do nothing;

-- XP, levels and match rewards.
alter table public.profiles
  add column if not exists matches integer not null default 0,
  add column if not exists wins integer not null default 0,
  add column if not exists kills integer not null default 0,
  add column if not exists last_match_at timestamptz;

-- The browser reports the result, so values are clamped and rate limited here.
-- This limits abuse but cannot prevent cheating: that needs a game server.
create or replace function public.record_match(p_placement integer, p_teams integer, p_kills integer, p_damage integer, p_seconds integer)
returns json language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype;
  v_teams integer := least(greatest(coalesce(p_teams, 2), 2), 16);
  v_place integer;
  v_kills integer := least(greatest(coalesce(p_kills, 0), 0), 15);
  v_damage integer := least(greatest(coalesce(p_damage, 0), 0), 3000);
  v_seconds integer := least(greatest(coalesce(p_seconds, 0), 0), 600);
  v_score numeric;
  v_xp integer;
  v_coins integer;
begin
  select * into me from profiles where id = auth.uid() for update;
  if not found then raise exception 'Sign in first'; end if;
  v_place := least(greatest(coalesce(p_placement, v_teams), 1), v_teams);
  if me.last_match_at is not null then
    if now() - me.last_match_at < interval '30 seconds' then
      raise exception 'Matches are being reported too fast';
    end if;
    v_seconds := least(v_seconds, extract(epoch from now() - me.last_match_at)::integer);
  end if;
  v_score := (v_teams - v_place)::numeric / (v_teams - 1);
  v_xp := round(60 + v_kills * 90 + v_damage * 0.25 + v_seconds * 0.6 + v_score * 250 + case when v_place = 1 then 300 else 0 end);
  v_coins := 15 + v_kills * 12 + round(v_score * 40) + case when v_place = 1 then 100 else 0 end;
  update profiles set xp = xp + v_xp, matches = matches + 1, kills = kills + v_kills,
    wins = wins + case when v_place = 1 then 1 else 0 end, last_match_at = now()
    where id = me.id;
  update wallets set coins = coins + v_coins where user_id = me.id;
  return json_build_object('xp', v_xp, 'coins', v_coins);
end $$;

revoke execute on function public.record_match(integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.record_match(integer, integer, integer, integer, integer) to authenticated;
