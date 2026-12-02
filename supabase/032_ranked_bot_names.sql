-- 032：AI 帳號換名字（2026-12-02 使用者給的名字，換掉比較無聊的 19 個）
update public.ranked_bots set name = v.name from (values
  ('bot30', '黃CEO'), ('bot29', '8菲特'), ('bot28', '傑哥'), ('bot27', '王妃天崩開局穿越來'), ('bot26', '超派'),
  ('bot25', '清水盧廣仲'), ('bot24', 'Thomas'), ('bot23', '來陰的'), ('bot20', 'Joe曼'), ('bot19', '札克'),
  ('bot17', '熊大'), ('bot15', '你多惠'), ('bot14', 'Andy'), ('bot12', '潔西卡'), ('bot11', 'Jolin'),
  ('bot09', '來一克'), ('bot07', '摳PP'), ('bot04', '羅解'), ('bot01', '椅子')
) as v(id, name) where ranked_bots.id = v.id;
