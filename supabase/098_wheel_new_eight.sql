-- 12-30 使用者挑的八個新炫技（搖手指、噓、拍灰塵、指隊友、抱歉、擦地板、躺平、撞胸）一開始就能放進輪盤
--   其他規則照 077_wheel_eight.sql 的 set_wheel，只多這八個代號。沒貼之前：放了新炫技的輪盤會整個存不進去
create or replace function public.set_wheel(p_wheel text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.player_progress;
  k text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_wheel is null or coalesce(cardinality(p_wheel), 0) > 8
     or exists (select 1 from unnest(p_wheel) x where x is null or x !~ '^[a-z0-9]{0,12}$')
     or exists (select 1 from unnest(p_wheel) x where x <> '' group by x having count(*) > 1) then
    raise exception 'bad wheel';
  end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  select * into r from public.player_progress where user_id = uid;
  foreach k in array p_wheel loop
    if k = '' then continue; end if;
    if k in ('taunt','hi5','thumb','clap','bonk','nono','shh','dust','point','sorry','towel','lie','chest') then continue; end if;
    if k in ('gouxiong','yaotou','shanshen','langzi') and r.welcome_mail_claimed_at is not null then continue; end if;
    if k = 'cheer' and r.exp >= 2000 then continue; end if;
    if k = 'fire' and 'cannon1' = any(r.achievements) then continue; end if;
    if k = 'wall' and 'wall' = any(r.achievements) then continue; end if;
    if k = 'crown' and 'pro1' = any(r.achievements) then continue; end if;
    if k like 'sp%' and substr(k, 3) = any(r.sprays) then continue; end if;
    raise exception 'locked emote';
  end loop;
  update public.player_progress set wheel = p_wheel, updated_at = now() where user_id = uid;
end; $$;
revoke all on function public.set_wheel(text[]) from public, anon;
grant execute on function public.set_wheel(text[]) to authenticated;
