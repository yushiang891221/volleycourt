-- 12-07 使用者：噴漆也用 T 輪盤（跟動作共用 4 格，Z 鍵拿掉）
--   輪盤代號＝'sp'＋噴漆代號（例：space、spblock、spveg），要擁有那張噴漆（player_progress.sprays，038）才能放
--   其他規則照 033_system_mail.sql 的 set_wheel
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
    if k like 'sp%' and substr(k, 3) = any(r.sprays) then continue; end if;
    raise exception 'locked emote';
  end loop;
  update public.player_progress set wheel = p_wheel, updated_at = now() where user_id = uid;
end; $$;
revoke all on function public.set_wheel(text[]) from public, anon;
grant execute on function public.set_wheel(text[]) to authenticated;
