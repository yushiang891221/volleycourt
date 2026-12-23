-- 各國延遲（只讀，不會改任何資料）：整份貼到 Supabase 的 SQL Editor 執行
--   資料＝每場比賽打完送的「比賽順暢度」，國家是 12-23 之後的版本才有，只留最近 14 天
--   只算正式站、接台北主機的比賽（自己當房主或單機的不算）
-- 看數字要注意：
--   1. 整體偏向「比較差」的場次：不順的全部送，順的只抽一成 → 所以另外列「順的場次」，兩個一起看
--   2. 每小時最多留 30 場，熱門時段的人會被少算；場數少於 20 的國家先不要下結論
--   3. 單位都是毫秒。單程＝到台北一趟；擊球來回＝按下擊球到主機確認（含主機處理）
--      每場先取那一場的中位數，再算各國的中位數和九成值（九成的場次比這個數字小）
with g as (
  select coalesce(e.ctx->>'cc', '不明') as cc,
         e.ctx->>'bad' = '1' as bad,
         case when jsonb_typeof(e.ctx->'nl'->'lat'->0) = 'number' then (e.ctx->'nl'->'lat'->>0)::numeric end as lat,
         case when jsonb_typeof(e.ctx->'nl'->'ack'->0) = 'number' then (e.ctx->'nl'->'ack'->>0)::numeric end as ack
  from public.error_events e
  where e.msg = '比賽順暢度' and e.env = 'prod' and e.ctx->>'srv' = '1' and e.at > now() - interval '14 days'
)
select cc as "國家",
       count(*) as "場數",
       count(*) filter (where bad) as "不順的場數",
       round(percentile_cont(0.5) within group (order by lat)::numeric) as "單程中位數",
       round(percentile_cont(0.9) within group (order by lat)::numeric) as "單程九成值",
       round(percentile_cont(0.5) within group (order by ack)::numeric) as "擊球來回中位數",
       round(percentile_cont(0.9) within group (order by ack)::numeric) as "擊球來回九成值",
       round((percentile_cont(0.5) within group (order by lat) filter (where not bad))::numeric) as "順的場次單程中位數"
from g
group by cc
order by count(*) desc, cc;
