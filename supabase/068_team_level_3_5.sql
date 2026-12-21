-- 068 球隊等級門檻下修（12-21 使用者「球隊加入等級調成3等 創辦5等 但金幣一樣」）
--   加入（邀請碼 join_team、申請 apply_team）：Lv10 → Lv3；創立 create_team：Lv10 → Lv5；建隊一樣 1000 金幣。
--   只換這三個函式的等級判斷，其他內容照 019／022 最新版；權限沿用（create or replace 不會改掉 grant）。
begin;

create or replace function public.create_team(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t public.teams; c text; n text := btrim(coalesce(p_name, ''));
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if public.player_level(uid) < 5 then raise exception 'level'; end if;
  if exists (select 1 from public.team_members where user_id = uid) then raise exception 'already in team'; end if;
  if public.team_cooling(uid) then raise exception 'cooldown'; end if;
  if not public.team_name_ok(n) then raise exception 'bad name'; end if;
  if exists (select 1 from public.teams where name = n) then raise exception 'name taken'; end if;
  update public.player_progress set coins = coins - 1000, updated_at = now() where user_id = uid and coins >= 1000;   -- 建隊 1000 金幣
  if not found then raise exception 'coins'; end if;
  loop c := upper(substr(md5(random()::text), 1, 6)); exit when not exists (select 1 from public.teams where code = c); end loop;
  insert into public.teams(code, name, owner) values (c, n, uid) returning * into t;
  insert into public.team_members(user_id, team_id, role) values (uid, t.id, 'owner');
  delete from public.team_applications where user_id = uid;
  perform public.team_log_add(t.id, 'create', uid, null);
  return to_jsonb(t);
end; $$;

create or replace function public.join_team(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t public.teams;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if public.player_level(uid) < 3 then raise exception 'level'; end if;
  if exists (select 1 from public.team_members where user_id = uid) then raise exception 'already in team'; end if;
  if public.team_cooling(uid) then raise exception 'cooldown'; end if;
  select * into t from public.teams where code = upper(btrim(coalesce(p_code, '')));
  if not found then raise exception 'no team'; end if;
  perform public.team_add_member(uid, t.id);
  return to_jsonb(t);
end; $$;

create or replace function public.apply_team(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t public.teams;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if public.player_level(uid) < 3 then raise exception 'level'; end if;
  if exists (select 1 from public.team_members where user_id = uid) then raise exception 'already in team'; end if;
  if public.team_cooling(uid) then raise exception 'cooldown'; end if;
  select * into t from public.teams where id = p_team;
  if not found then raise exception 'no team'; end if;
  if not t.open then raise exception 'closed'; end if;
  if (select count(*) from public.team_members where team_id = t.id) >= public.team_cap_of(t.id) then raise exception 'full'; end if;
  if (select count(*) from public.team_applications where user_id = uid) >= 5 then raise exception 'too many applications'; end if;
  insert into public.team_applications(user_id, team_id) values (uid, t.id) on conflict do nothing;
end; $$;

commit;
