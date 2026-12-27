-- 092 匿名建議的公開議題（使用者 12-27「我想要有一個像是公投議題的感覺 有人提了 就可以有人給這個議題覆議 或是有異議 在下面提出回覆」「覆議不用理由吧」「照這樣做」）
--   附議按一下就算、不用理由；異議要寫理由才算；留言不用先投票。發的人一律匿名。原本私下寄給作者的信箱（025）完全不動、不公開。
--   只有網站的 /api/issues（functions/api/issues.js，service_role）能讀寫；玩家的網頁不能直接碰這些表和函式。髒話、網址在那一層擋。
--   誰寫的放在 issue_who、issue_votes，任何函式都不會把帳號傳出去（作者也看不到，只能停掉「寫這則的人」）。
-- 在 Supabase → SQL Editor 貼上整段執行一次（可重複執行，資料不會不見）。要先執行過 004。
begin;

create table if not exists public.issues (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 5 and 20),
  body text not null check (char_length(body) between 10 and 300),
  status text not null default 'talk' check (status in ('talk', 'todo', 'done', 'no')),   -- 討論中、要做、做好了、先不做
  yes integer not null default 0, no integer not null default 0, posts integer not null default 0,
  hidden boolean not null default false,
  cleared boolean not null default false,          -- 作者看過說沒問題：之後再被檢舉也不會自動藏
  created_at timestamptz not null default now()
);
create index if not exists issues_top on public.issues (yes desc, id desc) where not hidden;
create table if not exists public.issue_posts (
  id bigint generated always as identity primary key,
  issue_id bigint not null references public.issues(id) on delete cascade,
  kind text not null check (kind in ('no', 'say', 'maker')),   -- 異議的理由、留言、作者回覆
  body text not null check (char_length(body) between 2 and 300),
  hidden boolean not null default false,
  cleared boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists issue_posts_issue on public.issue_posts (issue_id, id desc);
create table if not exists public.issue_votes (
  issue_id bigint not null references public.issues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  side smallint not null check (side in (1, -1)),
  post_id bigint references public.issue_posts(id) on delete set null,   -- 異議的那則理由
  created_at timestamptz not null default now(),
  primary key (issue_id, user_id)                 -- 一人一票
);
create index if not exists issue_votes_user on public.issue_votes (user_id);
create table if not exists public.issue_who (     -- 誰寫的：只用來擋洗版、停發言、收回自己的留言
  kind text not null check (kind in ('issue', 'post')),
  ref bigint not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (kind, ref)
);
create index if not exists issue_who_user on public.issue_who (user_id, created_at desc);
create table if not exists public.issue_reports (
  kind text not null check (kind in ('issue', 'post')),
  ref bigint not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (kind, ref, user_id)
);
create index if not exists issue_reports_user on public.issue_reports (user_id, created_at desc);
create table if not exists public.issue_mutes (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table if not exists public.issue_makers (user_id uuid primary key references auth.users(id) on delete cascade);   -- 作者
insert into public.issue_makers(user_id)          -- 跟 059 一樣的兩個帳號：場館NPC、使用者自己玩的
  select id from auth.users where id = '26abb975-d3c8-438e-b6fc-837e094481d5' or id::text like 'c2dfac0a-%' on conflict do nothing;

do $$ declare t text; begin
  foreach t in array array['issues', 'issue_posts', 'issue_votes', 'issue_who', 'issue_reports', 'issue_mutes', 'issue_makers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- 小工具 ----------
create or replace function public.issue_is_maker(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.issue_makers where user_id = p_user) $$;

create or replace function public.issue_json(i public.issues) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', i.id, 't', i.title, 's', i.status, 'y', i.yes, 'n', i.no, 'r', i.posts, 'at', floor(extract(epoch from i.created_at) * 1000));
$$;
create or replace function public.issue_post_json(p public.issue_posts) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'k', p.kind, 'b', p.body, 'at', floor(extract(epoch from p.created_at) * 1000));
$$;
create or replace function public.issue_count(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.issues;
begin
  update public.issues set yes = (select count(*) from public.issue_votes where issue_id = p_id and side = 1),
    no = (select count(*) from public.issue_votes where issue_id = p_id and side = -1),
    posts = (select count(*) from public.issue_posts where issue_id = p_id and not hidden) where id = p_id returning * into i;
  return public.issue_json(i);
end $$;
-- 能不能寫：打過一場比賽、沒被停發言、這一則離上一則 30 秒、一天 20 則（作者不受限）
create or replace function public.issue_can_write(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('issue:' || p_user, 0));   -- 同一個人同時送好幾則：排隊一則一則算（跟 057、091 一樣，不鎖帳號那張表）
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'login required'; end if;
  if public.issue_is_maker(p_user) then return; end if;
  if exists (select 1 from public.issue_mutes where user_id = p_user) then raise exception 'muted'; end if;
  if not exists (select 1 from public.match_records where user_id = p_user) then raise exception 'play first'; end if;
  if exists (select 1 from public.issue_who where user_id = p_user and created_at > now() - interval '30 seconds') then raise exception 'too fast'; end if;
  if (select count(*) from public.issue_who where user_id = p_user and created_at > now() - interval '1 day') >= 20 then raise exception 'too many'; end if;
end $$;

-- ---------- 看（誰都一樣，可以放在網站那層共用） ----------
create or replace function public.issue_list(p_sort text default 'top', p_page integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  with x as (select i, row_number() over (order by case when p_sort = 'new' then 0 else i.yes end desc, i.id desc) as k
    from public.issues i where not i.hidden order by k limit 21 offset least(greatest(p_page, 0), 50) * 20)
  select jsonb_build_object('list', coalesce(jsonb_agg(public.issue_json(i) order by k) filter (where k <= least(greatest(p_page, 0), 50) * 20 + 20), '[]'::jsonb), 'more', count(*) > 20) from x;
$$;
create or replace function public.issue_get(p_id bigint, p_before bigint default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.issue_json(i) || jsonb_build_object('b', i.body,
    'maker', coalesce((select jsonb_agg(public.issue_post_json(p) order by p.id desc) from public.issue_posts p where p.issue_id = i.id and p.kind = 'maker' and not p.hidden), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(public.issue_post_json(p) order by p.id desc) from (select * from public.issue_posts q
      where q.issue_id = i.id and q.kind <> 'maker' and not q.hidden and (p_before is null or q.id < p_before) order by q.id desc limit 20) p), '[]'::jsonb))
  from public.issues i where i.id = p_id and not i.hidden;
$$;

-- ---------- 我自己的（投哪邊、哪幾則是我寫的、是不是作者） ----------
create or replace function public.issue_me(p_user uuid, p_ids bigint[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'v', coalesce((select jsonb_object_agg(v.issue_id, v.side) from public.issue_votes v where v.user_id = p_user and v.issue_id = any(p_ids[1:200])), '{}'::jsonb),
    'mine', coalesce((select jsonb_agg(p.id) from public.issue_posts p join public.issue_who w on w.kind = 'post' and w.ref = p.id
      where w.user_id = p_user and p.issue_id = any(p_ids[1:200])), '[]'::jsonb),
    'maker', public.issue_is_maker(p_user),
    'flags', case when public.issue_is_maker(p_user) then (select count(*) from (
      select 1 from public.issues i where not i.cleared and (i.hidden or exists (select 1 from public.issue_reports r where r.kind = 'issue' and r.ref = i.id))
      union all select 1 from public.issue_posts p where not p.cleared and (p.hidden or exists (select 1 from public.issue_reports r where r.kind = 'post' and r.ref = p.id))) z) else 0 end);
$$;

-- ---------- 提議題、投票、留言、檢舉 ----------
create or replace function public.issue_new(p_user uuid, p_title text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform public.issue_can_write(p_user);
  if not public.issue_is_maker(p_user) and exists (select 1 from public.issue_who where kind = 'issue' and user_id = p_user
    and (created_at at time zone 'Asia/Taipei')::date = (now() at time zone 'Asia/Taipei')::date) then raise exception 'one a day'; end if;
  insert into public.issues(title, body) values (p_title, p_body) returning id into v_id;
  insert into public.issue_who(kind, ref, user_id) values ('issue', v_id, p_user);
  insert into public.issue_votes(issue_id, user_id, side) values (v_id, p_user, 1);   -- 提的人自己算一票附議
  return public.issue_count(v_id);
end $$;

-- p_side：1 附議（不用理由）、-1 異議（一定要有理由）、0 收回。改掉異議時，那則理由一起拿掉
create or replace function public.issue_vote(p_user uuid, p_id bigint, p_side integer, p_text text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare old public.issue_votes; v_post bigint; i public.issues;
begin
  if p_side is null or p_side not in (1, -1, 0) then raise exception 'bad side'; end if;
  select * into i from public.issues where id = p_id and not hidden for update;
  if not found then raise exception 'not found'; end if;
  if not exists (select 1 from public.match_records where user_id = p_user) and not public.issue_is_maker(p_user) then raise exception 'play first'; end if;
  select * into old from public.issue_votes where issue_id = p_id and user_id = p_user;
  if p_side >= 0 and p_side = coalesce(old.side, 0) then return public.issue_json(i) || jsonb_build_object('v', p_side, 'post', null); end if;   -- 沒有變：不用再寫一次
  if p_side = -1 then
    if old.side = -1 and old.post_id is not null then raise exception 'already'; end if;
    if p_text is null or char_length(p_text) not between 2 and 100 then raise exception 'reason required'; end if;
    perform public.issue_can_write(p_user);
    insert into public.issue_posts(issue_id, kind, body) values (p_id, 'no', p_text) returning id into v_post;
    insert into public.issue_who(kind, ref, user_id) values ('post', v_post, p_user);
  end if;
  if p_side = 0 then delete from public.issue_votes where issue_id = p_id and user_id = p_user;
  else insert into public.issue_votes(issue_id, user_id, side, post_id) values (p_id, p_user, p_side, v_post)
    on conflict (issue_id, user_id) do update set side = excluded.side, post_id = excluded.post_id, created_at = now(); end if;
  if old.post_id is not null then
    -- 被藏起來或被檢舉過的留著給作者看，不讓人用改票把它清掉
    if exists (select 1 from public.issue_posts p where p.id = old.post_id and (p.hidden or exists (select 1 from public.issue_reports r where r.kind = 'post' and r.ref = p.id))) then
      update public.issue_posts set hidden = true where id = old.post_id;
    else delete from public.issue_reports where kind = 'post' and ref = old.post_id; delete from public.issue_posts where id = old.post_id; end if;
    -- issue_who 留著：改來改去也算次數，擋洗版
  end if;
  return public.issue_count(p_id) || jsonb_build_object('v', p_side, 'post', v_post);
end $$;

create or replace function public.issue_say(p_user uuid, p_id bigint, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_post public.issue_posts; mk boolean := public.issue_is_maker(p_user);
begin
  perform 1 from public.issues where id = p_id and not hidden for update;
  if not found then raise exception 'not found'; end if;
  if p_text is null or char_length(p_text) not between 2 and (case when mk then 300 else 100 end) then raise exception 'bad text'; end if;
  perform public.issue_can_write(p_user);
  insert into public.issue_posts(issue_id, kind, body) values (p_id, case when mk then 'maker' else 'say' end, p_text) returning * into v_post;
  insert into public.issue_who(kind, ref, user_id) values ('post', v_post.id, p_user);
  return public.issue_count(p_id) || jsonb_build_object('post', public.issue_post_json(v_post));
end $$;

-- 票不見的時候（收回、刪帳號）：理由一起拿掉、票數重算
create or replace function public.issue_vote_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.post_id is not null then
    if exists (select 1 from public.issue_posts p where p.id = old.post_id and (p.hidden or exists (select 1 from public.issue_reports r where r.kind = 'post' and r.ref = p.id))) then
      update public.issue_posts set hidden = true where id = old.post_id;
    else delete from public.issue_posts where id = old.post_id; end if;
  end if;
  perform public.issue_count(old.issue_id);
  return null;
end $$;
drop trigger if exists issue_vote_gone on public.issue_votes;
create trigger issue_vote_gone after delete on public.issue_votes for each row execute function public.issue_vote_gone();

-- 收回自己的留言（異議的理由要改票才會不見）
create or replace function public.issue_unsay(p_user uuid, p_post bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_issue bigint;
begin
  select p.issue_id into v_issue from public.issue_posts p join public.issue_who w on w.kind = 'post' and w.ref = p.id
    where p.id = p_post and w.user_id = p_user and p.kind in ('say', 'maker');
  if v_issue is null then raise exception 'not found'; end if;
  perform 1 from public.issues where id = v_issue for update;
  if exists (select 1 from public.issue_reports where kind = 'post' and ref = p_post) then update public.issue_posts set hidden = true where id = p_post;
  else delete from public.issue_posts where id = p_post; end if;
  return public.issue_count(v_issue);
end $$;

-- 檢舉：3 個不同的人就先藏起來，等作者看
create or replace function public.issue_report(p_user uuid, p_kind text, p_ref bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_issue bigint; ok boolean;
begin
  if p_kind = 'issue' then select id into v_issue from public.issues where id = p_ref and not hidden;
  elsif p_kind = 'post' then select issue_id into v_issue from public.issue_posts where id = p_ref and not hidden and kind <> 'maker'; end if;
  if v_issue is null then raise exception 'not found'; end if;
  if not exists (select 1 from public.match_records where user_id = p_user) then raise exception 'play first'; end if;
  if (select count(*) from public.issue_reports where user_id = p_user and created_at > now() - interval '1 day') >= 20 then raise exception 'too many'; end if;
  perform 1 from public.issues where id = v_issue for update;
  if p_kind = 'issue' then select not cleared into ok from public.issues where id = p_ref; else select not cleared into ok from public.issue_posts where id = p_ref; end if;   -- 排到了才看：作者可能剛按過「沒問題」
  insert into public.issue_reports(kind, ref, user_id) values (p_kind, p_ref, p_user) on conflict do nothing;
  if ok and (select count(*) from public.issue_reports where kind = p_kind and ref = p_ref) >= 3 then
    if p_kind = 'issue' then update public.issues set hidden = true where id = p_ref; else update public.issue_posts set hidden = true where id = p_ref; perform public.issue_count(v_issue); end if;
  end if;
  return '{"ok":true}'::jsonb;
end $$;

-- ---------- 作者 ----------
create or replace function public.issue_flags(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.issue_is_maker(p_user) then raise exception 'not maker'; end if;
  return coalesce((select jsonb_agg(z.j order by z.n desc, z.at desc) from (
    select jsonb_build_object('kind', 'issue', 'ref', i.id, 'issue', i.id, 't', i.title, 'b', i.body, 'hidden', i.hidden, 'c', c.n) j, c.n, i.created_at at
      from public.issues i cross join lateral (select count(*) n from public.issue_reports r where r.kind = 'issue' and r.ref = i.id) c where not i.cleared and (i.hidden or c.n > 0)
    union all
    select jsonb_build_object('kind', 'post', 'ref', p.id, 'issue', p.issue_id, 't', i.title, 'b', p.body, 'hidden', p.hidden, 'c', c.n), c.n, p.created_at
      from public.issue_posts p join public.issues i on i.id = p.issue_id cross join lateral (select count(*) n from public.issue_reports r where r.kind = 'post' and r.ref = p.id) c where not p.cleared and (p.hidden or c.n > 0)
    order by 2 desc, 3 desc limit 50) z), '[]'::jsonb);
end $$;
-- p_op：status（p_val＝talk todo done no）、hide 藏、ok 沒問題（放回來，之後不再自動藏）、mute 藏起來並停掉寫的人的發言
create or replace function public.issue_manage(p_user uuid, p_op text, p_kind text, p_ref bigint, p_val text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_issue bigint; who uuid;
begin
  if not public.issue_is_maker(p_user) then raise exception 'not maker'; end if;
  if p_kind = 'issue' then select id into v_issue from public.issues where id = p_ref; elsif p_kind = 'post' then select issue_id into v_issue from public.issue_posts where id = p_ref; end if;
  if v_issue is null then raise exception 'not found'; end if;
  perform 1 from public.issues where id = v_issue for update;
  if p_op = 'status' and p_kind = 'issue' then update public.issues set status = p_val where id = p_ref;
  elsif p_op in ('hide', 'ok', 'mute') then
    if p_kind = 'issue' then update public.issues set hidden = p_op <> 'ok', cleared = true where id = p_ref;
    else update public.issue_posts set hidden = p_op <> 'ok', cleared = true where id = p_ref; end if;
    if p_op = 'mute' then
      select user_id into who from public.issue_who where kind = p_kind and ref = p_ref;
      if who is not null and not public.issue_is_maker(who) then insert into public.issue_mutes(user_id) values (who) on conflict do nothing; end if;
    end if;
  else raise exception 'bad op'; end if;
  return public.issue_count(v_issue);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('issue_is_maker', 'issue_json', 'issue_post_json', 'issue_count', 'issue_vote_gone', 'issue_can_write', 'issue_list', 'issue_get', 'issue_me', 'issue_new', 'issue_vote', 'issue_say', 'issue_unsay', 'issue_report', 'issue_flags', 'issue_manage') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
commit;

-- 貼完看這一行：作者帳號應該是 2
select (select count(*) from public.issue_makers) as 作者帳號, (select count(*) from public.issues) as 議題數;
