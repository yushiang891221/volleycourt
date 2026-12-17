-- 060 主辦修改比賽設定（2026-12-17）
-- 使用者 12-17「不能編輯我想要的隊伍數像是2隊之類的 然後按辦了就不能編輯了這不對」
-- → 已同意的主辦（三位都可以），籌備中或報名中、開賽前 5 分鐘以前，可以改：名稱、開賽時間、每局幾分、局數、最多幾隊（2～16）、
--   每隊至少報到幾人、報名費、冠軍稱號。只給要改的欄位。
--   不讓報名的人吃虧：已經有人報名就不能改報名費；隊伍數不能改到比已經有人的隊伍少。
-- 要在 058、059 之後貼。重貼不會壞。

create or replace function public.cup_edit(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tester boolean;
  nm text; tt text; st timestamptz; mt integer; fe integer;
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
  update public.cups set name = nm, title = tt, starts_at = st, signup_until = st - interval '5 minutes', max_teams = mt, fee = fe,
    score_to = coalesce((p->>'score_to')::int, score_to), best_of = coalesce((p->>'best_of')::int, best_of), min_humans = coalesce((p->>'min_humans')::int, min_humans)
    where id = p_id returning * into c;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_edit(bigint, jsonb) from public, anon;
grant execute on function public.cup_edit(bigint, jsonb) to authenticated;
