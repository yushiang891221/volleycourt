-- 066 辦比賽：測試帳號有人報名後也能改參加等級（12-21 使用者「讓我測試帳號還是可以調整參加等級」）
--   只換 cup_edit：一般主辦照 065（有人報名就鎖等級），測試帳號不鎖。報名費照樣有人報名就鎖。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 065。
begin;

create or replace function public.cup_edit(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tester boolean;
  nm text; tt text; st timestamptz; mt integer; fe integer; lv integer; tr text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or not exists (select 1 from public.cup_hosts where cup_id = p_id and user_id = uid and accepted_at is not null) then raise exception 'not host'; end if;
  if c.status not in ('draft', 'open') or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  tester := public.cup_is_tester(uid);
  nm := coalesce(btrim(p->>'name'), c.name);
  tt := case when p ? 'title' then coalesce(nullif(btrim(p->>'title'), ''), nm || '冠軍') else c.title end;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
  st := coalesce((p->>'starts_at')::timestamptz, c.starts_at);
  if st <> c.starts_at and (st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '7 days') then raise exception 'bad start'; end if;
  mt := coalesce((p->>'max_teams')::int, c.max_teams);
  if mt not between 2 and 16 then raise exception 'bad teams'; end if;
  if exists (select 1 from public.cup_entries where cup_id = p_id and team >= mt) then raise exception 'teams in use'; end if;
  fe := coalesce((p->>'fee')::int, c.fee);
  if fe not between 0 and 500 then raise exception 'bad fee'; end if;
  if fe <> c.fee and exists (select 1 from public.cup_entries where cup_id = p_id) then raise exception 'fee locked'; end if;
  lv := coalesce((p->>'min_lv')::int, c.min_lv);   -- 065：參加等級（一般主辦：已經有人報名就不能改，不讓報名的人被擋掉）
  if lv not between 5 and 100 then raise exception 'bad level'; end if;
  if lv <> c.min_lv and not tester and exists (select 1 from public.cup_entries where cup_id = p_id) then raise exception 'level locked'; end if;   -- 066：測試帳號有人報名也能改
  tr := coalesce(nullif(p->>'trophy', ''), c.trophy);   -- 065：獎盃種類（隨時可以改）
  if tr not in ('cup', 'ball') then raise exception 'bad trophy'; end if;
  update public.cups set name = nm, title = tt, starts_at = st, signup_until = st - interval '5 minutes', max_teams = mt, fee = fe, min_lv = lv, trophy = tr,
    score_to = coalesce((p->>'score_to')::int, score_to), best_of = coalesce((p->>'best_of')::int, best_of), min_humans = coalesce((p->>'min_humans')::int, min_humans)
    where id = p_id returning * into c;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_edit(bigint, jsonb) from public, anon;
grant execute on function public.cup_edit(bigint, jsonb) to authenticated;

commit;
