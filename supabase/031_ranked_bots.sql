-- 031：AI 天梯（2026-12-02 使用者）
-- 30 個 AI 帳號：不顯示在大廳、天梯排行榜（存在自己的表，不是登入帳號）；伺服器在背景真的模擬 AI 對 AI 累積積分，
-- 積分賽補位時挑分數接近的 AI 帳號上場。skill＝隱藏實力（AI 強度 0.6 新手 ～ 5 企聯），玩家看不到。
-- 看分數：Supabase → Table Editor → ranked_bot_board（照 2 對 2 分數排）

create table if not exists public.ranked_bots (
  id text primary key,
  name text not null,
  skill real not null check (skill between 0.6 and 5),
  created_at timestamptz not null default now()
);

create table if not exists public.ranked_bot_ratings (
  bot text not null references public.ranked_bots(id) on delete cascade,
  mode text not null check (mode in ('2v2', '6v6')),
  rating integer not null default 1000,
  games integer not null default 0,
  wins integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (bot, mode)
);

-- 只有伺服器（service_role）能讀寫；網頁、玩家都看不到
alter table public.ranked_bots enable row level security;
alter table public.ranked_bot_ratings enable row level security;
revoke all on public.ranked_bots, public.ranked_bot_ratings from anon, authenticated;

insert into public.ranked_bots (id, name, skill) values
  ('bot01', '椅子', 0.8), ('bot02', '小柚子', 0.9), ('bot03', '排球菜鳥', 1.0), ('bot04', '羅解', 1.1), ('bot05', '晴天', 1.2),
  ('bot06', '小胖', 1.35), ('bot07', '摳PP', 1.5), ('bot08', '米粒', 1.6), ('bot09', '來一克', 1.75), ('bot10', '咖啡', 1.9),
  ('bot11', 'Jolin', 2.0), ('bot12', '潔西卡', 2.15), ('bot13', '布丁', 2.3), ('bot14', 'Andy', 2.4), ('bot15', '你多惠', 2.55),
  ('bot16', '小雨', 2.7), ('bot17', '熊大', 2.85), ('bot18', '牛奶糖', 3.0), ('bot19', '札克', 3.1), ('bot20', 'Joe曼', 3.25),
  ('bot21', '跳跳', 3.4), ('bot22', '小魚', 3.55), ('bot23', '來陰的', 3.7), ('bot24', 'Thomas', 3.85), ('bot25', '清水盧廣仲', 4.0),
  ('bot26', '超派', 4.2), ('bot27', '王妃天崩開局穿越來', 4.4), ('bot28', '傑哥', 4.6), ('bot29', '8菲特', 4.8), ('bot30', '黃CEO', 4.95)
on conflict (id) do nothing;

insert into public.ranked_bot_ratings (bot, mode)
select b.id, m.mode from public.ranked_bots b cross join (values ('2v2'), ('6v6')) m(mode)
on conflict do nothing;

-- 給管理員看的排行（只有在 Supabase 後台看得到）
create or replace view public.ranked_bot_board as
select b.id, b.name, b.skill as 隱藏實力,
  r2.rating as "2v2分數", r2.games as "2v2場數", r2.wins as "2v2勝場",
  r6.rating as "6v6分數", r6.games as "6v6場數", r6.wins as "6v6勝場",
  greatest(r2.updated_at, r6.updated_at) as 最後更新
from public.ranked_bots b
left join public.ranked_bot_ratings r2 on r2.bot = b.id and r2.mode = '2v2'
left join public.ranked_bot_ratings r6 on r6.bot = b.id and r6.mode = '6v6'
order by r2.rating desc nulls last;
revoke all on public.ranked_bot_board from anon, authenticated;
