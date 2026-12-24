-- 083（2026-12-24 使用者選「要擋」）：暱稱、隊名、盃賽名稱和冠軍稱號，不能有拿身心障礙罵人的詞。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。這份是 tools/gen-slur-sql.mjs 產生的，別手改。
-- 中間夾空格、符號、英文數字也擋得到；盃賽介紹文、聊天不受影響。房名在台北伺服器擋。
-- 已經取好的名字不會被改，也不影響其他功能；只有「取新名字、換名字」時檢查。
begin;
create or replace function public.vb_slur_name(t text) returns boolean
language sql immutable parallel safe set search_path = '' as $fn$
  select t is not null and regexp_replace(
    regexp_replace(translate(lower(normalize(t, NFKC)), '妳癡淦榦么妈机鸡贱杂种废脑残强马货烂笔碍杀们帐账阴茎轮爱约叁懒鸟啰猪瘫启啓聋哑瘂经', '你痴幹幹夭媽機雞賤雜種廢腦殘強馬貨爛筆礙殺們帳帳陰莖輪愛約三懶鳥囉豬癱啟啟聾啞啞經'), '\s', '', 'g'),
    '心智障|電腦癱|低能見度|低能量|低能耗', '〇', 'g'
  ) ~ '殘(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}殘)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}障(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}障)*|殘(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}殘)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}廢(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}廢)*|殘(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}殘)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}疾(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}疾)*|智(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}殘(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}殘)*|腦(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}腦)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}殘(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}殘)*|腦(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}腦)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}癱(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}癱)*|智(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}障(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}障)*|智(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}缺(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}缺)*|弱(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}弱)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智)*|低(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}低)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}能(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}能)*|白(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}白)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}痴(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}痴)*|智(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}能(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}能)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}不(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}不)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}足(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}足)*|智(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}能(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}能)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}障(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}障)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}礙(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}礙)*|啟(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}啟)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}智)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}班(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}班)*|唐(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}唐)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}氏(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}氏)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}症(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}症)*|瘸(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}瘸)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子)*|跛(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}跛)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子)*|聾(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}聾)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子)*|啞(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}啞)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}巴(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}巴)*|瞎(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}瞎)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}子)*|神(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}神)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}經(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}經)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}病(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}病)*|精(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}精)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}神(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}神)*[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}病(?:[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3105-\u312f\u31a0-\u31bf\u3007]{0,3}病)*'
$fn$;

create or replace function public.vb_profiles_slur_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if ((tg_op = 'INSERT' or new.nickname is distinct from old.nickname) and public.vb_slur_name(new.nickname)) then
    raise exception 'bad nickname' using errcode = 'P0001';
  end if;
  return new;
end $fn$;
drop trigger if exists vb_profiles_slur_guard on public.profiles;
create trigger vb_profiles_slur_guard before insert or update of nickname on public.profiles
  for each row execute function public.vb_profiles_slur_guard();

create or replace function public.vb_teams_slur_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if ((tg_op = 'INSERT' or new.name is distinct from old.name) and public.vb_slur_name(new.name)) then
    raise exception 'bad name' using errcode = 'P0001';
  end if;
  return new;
end $fn$;
drop trigger if exists vb_teams_slur_guard on public.teams;
create trigger vb_teams_slur_guard before insert or update of name on public.teams
  for each row execute function public.vb_teams_slur_guard();

create or replace function public.vb_cups_slur_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if ((tg_op = 'INSERT' or new.name is distinct from old.name) and public.vb_slur_name(new.name))
     or ((tg_op = 'INSERT' or new.title is distinct from old.title) and public.vb_slur_name(new.title)) then
    raise exception 'bad words' using errcode = 'P0001';
  end if;
  return new;
end $fn$;
drop trigger if exists vb_cups_slur_guard on public.cups;
create trigger vb_cups_slur_guard before insert or update of name, title on public.cups
  for each row execute function public.vb_cups_slur_guard();
commit;

-- 執行完下面會列出：以前取的名字裡，各有幾個（只數數量，不改任何人的名字）
select (select count(*) from public.profiles where public.vb_slur_name(nickname)) as "暱稱有這類詞",
       (select count(*) from public.teams where public.vb_slur_name(name)) as "隊名有這類詞",
       (select count(*) from public.cups where public.vb_slur_name(name) or public.vb_slur_name(title)) as "盃賽有這類詞",
       (select count(*) from public.profiles where public.vb_emoji_name(nickname)) as "暱稱有表情符號",
       (select count(*) from public.teams where public.vb_emoji_name(name)) as "隊名有表情符號",
       (select count(*) from public.cups where public.vb_emoji_name(name) or public.vb_emoji_name(title)) as "盃賽有表情符號";
