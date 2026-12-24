-- 086（2026-12-24）：配件和「我的 3 格造型」跟著帳號走，換裝置也在（以前只存在那一台）
--   equip：null＝從沒存過；''＝存過、什麼都沒戴；其他＝配件代碼（js/avatar-toy.js 的 encodeEquip，第 6 個字是耳機）
--   mine：null＝從沒存過；不然是剛好 3 格，每格 null 或 {"l":外觀,"e":配件,"k":球衣}（js/look-draft.js 的 slotFrom）
--   耳機沒領過七天第 1 天就拿掉；限量 T 恤只留他領的那一款，不是就換橘色。存和讀都會濾。只有自己讀得到。
--   要先執行過 030、044。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。貼之前網頁照舊只存那台裝置。
begin;

alter table public.player_looks add column if not exists equip text, add column if not exists mine jsonb;

create or replace function public.look_equip_ok(c text) returns boolean
language sql immutable set search_path = '' as $$ select c is null or c = '' or c ~ '^e[0-9a-z]{4,16}$' $$;

create or replace function public.look_equip_fit(c text, phones boolean) returns text
language sql immutable set search_path = '' as $$ select case when not phones and char_length(c) >= 6 then overlay(c placing '0' from 6 for 1) else c end $$;

create or replace function public.look_mine_ok(j jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare s jsonb; k jsonb;
begin
  if j is null then return true; end if;
  if jsonb_typeof(j) <> 'array' or octet_length(j::text) > 1500 then return false; end if;
  if jsonb_array_length(j) <> 3 then return false; end if;
  for s in select value from jsonb_array_elements(j) loop
    if jsonb_typeof(s) = 'null' then continue; end if;
    if jsonb_typeof(s) <> 'object' then return false; end if;
    k := s->'k';
    if coalesce(jsonb_typeof(s->'l'), '') <> 'string' or coalesce(jsonb_typeof(s->'e'), '') <> 'string' or coalesce(jsonb_typeof(k), '') <> 'object' then return false; end if;
    if s->>'l' !~ '^r2[0-9a-z]{12}[0-9]{2}$' or not public.look_equip_ok(s->>'e') then return false; end if;
    if not coalesce(case k->>'t'
        when 'orange' then true when 'blue' then true
        when 'team' then jsonb_typeof(k->'i') = 'number' and k->>'i' ~ '^[0-4]$' and jsonb_typeof(k->'c') = 'string' and public.jersey_code_ok(k->>'c')
        when 'tee' then jsonb_typeof(k->'n') = 'number' and k->>'n' ~ '^[0-3]$' end, false) then return false; end if;
  end loop;
  return true;
end; $$;

-- 只留認得的欄位，拿掉沒有的東西
create or replace function public.look_mine_fit(j jsonb, phones boolean, tee integer) returns jsonb
language sql immutable set search_path = '' as $$
  select case when j is null then null else (
    select jsonb_agg(case when jsonb_typeof(x.s) = 'null' then 'null'::jsonb else jsonb_build_object('l', x.s->>'l', 'e', public.look_equip_fit(x.s->>'e', phones), 'k',
      case x.s->'k'->>'t' when 'blue' then '{"t":"blue"}'::jsonb
        when 'team' then jsonb_build_object('t', 'team', 'i', x.s->'k'->'i', 'c', x.s->'k'->'c')
        when 'tee' then case when (x.s->'k'->>'n')::int = tee then jsonb_build_object('t', 'tee', 'n', tee) else '{"t":"orange"}'::jsonb end
        else '{"t":"orange"}'::jsonb end) end order by x.o)
    from jsonb_array_elements(j) with ordinality x(s, o)) end;
$$;

create or replace function public.my_looks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.player_looks; ph boolean; tee integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into r from public.player_looks where user_id = uid;
  select 1 = any(p.week_claimed), p.week_tee into ph, tee from public.player_progress p where p.user_id = uid;
  return jsonb_build_object('m', r.look_m, 'f', r.look_f, 'equip', public.look_equip_fit(r.equip, coalesce(ph, false)), 'mine', public.look_mine_fit(r.mine, coalesce(ph, false), tee));
end; $$;

-- 一次存齊。哪一項給 null 就是那一項不動
create or replace function public.save_my_looks(p_m text default null, p_f text default null, p_equip text default null, p_mine jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); ph boolean; tee integer; e text; j jsonb := nullif(p_mine, 'null'::jsonb);
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.look_code_ok(p_m, '0') or not public.look_code_ok(p_f, '1') then raise exception 'bad look'; end if;
  if not public.look_equip_ok(p_equip) then raise exception 'bad equip'; end if;
  if not public.look_mine_ok(j) then raise exception 'bad mine'; end if;
  select 1 = any(p.week_claimed), p.week_tee into ph, tee from public.player_progress p where p.user_id = uid;
  e := public.look_equip_fit(p_equip, coalesce(ph, false)); j := public.look_mine_fit(j, coalesce(ph, false), tee);
  insert into public.player_looks as t (user_id, look_m, look_f, equip, mine) values (uid, p_m, p_f, e, j)
  on conflict (user_id) do update set look_m = coalesce(excluded.look_m, t.look_m), look_f = coalesce(excluded.look_f, t.look_f),
    equip = coalesce(excluded.equip, t.equip), mine = coalesce(excluded.mine, t.mine), updated_at = now();
end; $$;

revoke all on function public.look_equip_ok(text), public.look_equip_fit(text, boolean), public.look_mine_ok(jsonb), public.look_mine_fit(jsonb, boolean, integer) from public, anon, authenticated;
revoke all on function public.my_looks(), public.save_my_looks(text, text, text, jsonb) from public, anon;
grant execute on function public.my_looks(), public.save_my_looks(text, text, text, jsonb) to authenticated;
commit;

-- 執行完應該看到：好了 = 2
select count(*) as "好了" from information_schema.columns where table_schema = 'public' and table_name = 'player_looks' and column_name in ('equip', 'mine');
