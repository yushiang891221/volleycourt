-- WEB-033：新手系統郵件一次性贈送四個炫技；在 Supabase SQL Editor 執行。
begin;

alter table public.player_progress
  add column if not exists welcome_mail_claimed_at timestamptz;

alter table public.player_progress alter column wheel set default '{taunt,thumb,clap,hi5}';
-- 將仍使用舊預設的帳號更新成新的四個預設炫技；保留玩家自行編排的輪盤。
update public.player_progress set wheel = '{taunt,thumb,clap,hi5}' where wheel = '{hi5,taunt}';

create or replace function public.claim_welcome_mail() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  claimed timestamptz;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  update public.player_progress
    set welcome_mail_claimed_at = now(), updated_at = now()
    where user_id = uid and welcome_mail_claimed_at is null
    returning welcome_mail_claimed_at into claimed;
  if claimed is null then
    select welcome_mail_claimed_at into claimed from public.player_progress where user_id = uid;
    return jsonb_build_object('claimed', false, 'claimed_at', claimed);
  end if;
  return jsonb_build_object('claimed', true, 'claimed_at', claimed);
end; $$;

-- 只有預設四個動作、達到原解鎖條件的動作、或已領郵件的四個動作可以裝進輪盤。
create or replace function public.set_wheel(p_wheel text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.player_progress;
  k text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_wheel is null or coalesce(cardinality(p_wheel), 0) > 4
     or exists (select 1 from unnest(p_wheel) x where x !~ '^[a-z0-9]{1,12}$')
     or cardinality(p_wheel) <> (select count(distinct x) from unnest(p_wheel) x) then
    raise exception 'bad wheel';
  end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  select * into r from public.player_progress where user_id = uid;
  foreach k in array p_wheel loop
    if k in ('taunt','hi5','thumb','clap') then continue; end if;
    if k in ('gouxiong','yaotou','shanshen','langzi') and r.welcome_mail_claimed_at is not null then continue; end if;
    if k = 'cheer' and r.exp >= 2000 then continue; end if;
    if k = 'fire' and 'cannon1' = any(r.achievements) then continue; end if;
    if k = 'wall' and 'wall' = any(r.achievements) then continue; end if;
    if k = 'crown' and 'pro1' = any(r.achievements) then continue; end if;
    raise exception 'locked emote';
  end loop;
  update public.player_progress set wheel = p_wheel, updated_at = now() where user_id = uid;
end; $$;

revoke all on function public.claim_welcome_mail(), public.set_wheel(text[]) from public, anon;
grant execute on function public.claim_welcome_mail(), public.set_wheel(text[]) to authenticated;
commit;
