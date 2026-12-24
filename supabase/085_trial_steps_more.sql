-- 085（2026-12-24）：訪客試玩多記八步，看新玩家在教學的哪一步離開（使用者選先改「開場 3 分鐘」）
--   move／recv／set／spike／block 教學裡第一次做到走位、接球、舉球、扣球、攔網；free 教完或跳過後自己第一次碰到球；
--   doneT 教完的人打完、doneS 按跳過的人打完。原本七步和已經記的數字都不變，一樣只有合計，不記是誰。
--   要先執行過 076。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行，不會歸零）。
begin;
alter table public.trial_steps drop constraint if exists trial_steps_step_check;
alter table public.trial_steps add constraint trial_steps_step_check
  check (step in ('open', 'start', 'move', 'recv', 'set', 'spike', 'block', 'taught', 'skip', 'free', 'done', 'doneT', 'doneS', 'login', 'real'));
commit;

-- 執行完應該看到：可以多記八步 = true
select pg_get_constraintdef(oid) like '%doneS%' as "可以多記八步" from pg_constraint
  where conrelid = 'public.trial_steps'::regclass and conname = 'trial_steps_step_check';
