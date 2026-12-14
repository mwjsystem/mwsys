-- =====================================================================
-- 東海堂（新 ID 2）の移行前の確認：システム的なマスタが ID 2 にそろっているか（読むだけ。何も変えない）
--
-- 実行: Hasura コンソール > Data > SQL に全部貼って Run（psql でもそのまま流せる）
--       見るスキーマは下の p の 'test'。public を見るときは 'public' に替えてもう 1 回
--
-- 出るもの（1 つの表）
--   1 行数   … id 列のあるマスタ（ms*）と採番（trnumber）の ID 1・ID 2 の行数
--              ★ = ID 1 にあって ID 2 が 0 件（足りない候補。ID 2 に要らない表もある）
--   2 会社設定 … mssystem の ID ごとの行
--   3 00TMP  … 商品グループ 00TMP（goods_2.sql で追加する商品が使う）
--   4 レート … msrate の USD（ID ごとの行数・期間）
--   5 採番   … trnumber の種別ごとの番号（ID 1 / ID 2）
-- =====================================================================
WITH p AS (SELECT 'test'::text AS s),
tbls AS (
  SELECT c.table_name AS t
    FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
   WHERE c.table_schema = (SELECT s FROM p) AND c.column_name = 'id'
     AND (c.table_name LIKE 'ms%' OR c.table_name = 'trnumber')
),
cnt AS (
  SELECT t,
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I.%I WHERE id = 1', (SELECT s FROM p), t), false, true, '')))[1]::text::bigint AS n1,
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I.%I WHERE id = 2', (SELECT s FROM p), t), false, true, '')))[1]::text::bigint AS n2
    FROM tbls
),
q AS (
  SELECT x.s::text AS v FROM p x
)
SELECT * FROM (
  SELECT '1 行数' AS 区分, t AS 項目, n1::text AS "ID 1", n2::text AS "ID 2",
         CASE WHEN n1 > 0 AND n2 = 0 THEN '★ ID 2 に無い' WHEN n2 > 0 AND n2 < n1 THEN 'ID 2 が少ない' ELSE '' END AS 判定,
         CASE WHEN n1 > 0 AND n2 = 0 THEN 0 ELSE 1 END AS ord
    FROM cnt
  UNION ALL
  SELECT '2 会社設定', 'mssystem',
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I.mssystem WHERE id = 1', (SELECT v FROM q)), false, true, '')))[1]::text,
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I.mssystem WHERE id = 2', (SELECT v FROM q)), false, true, '')))[1]::text,
         '行数', 2
  UNION ALL
  SELECT '3 00TMP', 'msggroup code = 00TMP',
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I.msggroup WHERE id = 1 AND trim(code) = ''00TMP''', (SELECT v FROM q)), false, true, '')))[1]::text,
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I.msggroup WHERE id = 2 AND trim(code) = ''00TMP''', (SELECT v FROM q)), false, true, '')))[1]::text,
         '行数', 3
  UNION ALL
  SELECT '4 レート', 'msrate USD（行数 / 期間 / 最新のレート）',
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) || '' / '' || coalesce(min(day) || '' ～ '' || max(day), ''-'') || '' / '' || coalesce((SELECT rate FROM %1$I.msrate WHERE id = 1 AND currency = ''USD'' ORDER BY day DESC LIMIT 1)::text, ''-'') AS n FROM %1$I.msrate WHERE id = 1 AND currency = ''USD''', (SELECT v FROM q)), false, true, '')))[1]::text,
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) || '' / '' || coalesce(min(day) || '' ～ '' || max(day), ''-'') || '' / '' || coalesce((SELECT rate FROM %1$I.msrate WHERE id = 2 AND currency = ''USD'' ORDER BY day DESC LIMIT 1)::text, ''-'') AS n FROM %1$I.msrate WHERE id = 2 AND currency = ''USD''', (SELECT v FROM q)), false, true, '')))[1]::text,
         '', 4
  UNION ALL
  SELECT '5 採番', 'trnumber 種別ごと（種別=番号）',
         (xpath('/row/n/text()', query_to_xml(format('SELECT coalesce(string_agg(type || ''='' || curnum, '', '' ORDER BY type), ''-'') AS n FROM %I.trnumber WHERE id = 1', (SELECT v FROM q)), false, true, '')))[1]::text,
         (xpath('/row/n/text()', query_to_xml(format('SELECT coalesce(string_agg(type || ''='' || curnum, '', '' ORDER BY type), ''-'') AS n FROM %I.trnumber WHERE id = 2', (SELECT v FROM q)), false, true, '')))[1]::text,
         '', 5
) r
ORDER BY ord, 項目;
