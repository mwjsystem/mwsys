-- 東海堂（ID 2）のマスタを入れるための下調べ（読むだけ）。新システムの test で流す（Hasura の SQL 画面に貼って Run。A5:SQL でもよい）
--   1 列     … 入れる先のマスタの列の一覧
--   2 外部キー … 入れる先のマスタを指している外部キー（伝票を入れる前にそろっていないと止まるもの）
--   3 中身   … ID 1・ID 2 の今の行（現行の ID 1 と見比べて、区分・コードの対応を確かめる）
-- 担当者は コード・名前・並び だけ。口座（msskoza）の中身は出さない
SELECT '1 列' AS 区分, c.table_name::text AS 項目,
       string_agg(c.column_name || ':' || c.data_type || CASE WHEN c.is_nullable = 'NO' THEN '*' ELSE '' END, ', ' ORDER BY c.ordinal_position) AS 内容
  FROM information_schema.columns c
 WHERE c.table_schema = 'test'
   AND c.table_name IN ('msbunrui', 'msbkbn', 'msstaff', 'msstore', 'mshaisou', 'mshokuri', 'mshktime', 'msholiday', 'msskoza', 'msggroup', 'mssystem', 'trnumber')
 GROUP BY c.table_name
UNION ALL
SELECT '2 外部キー', k.conrelid::regclass::text, pg_get_constraintdef(k.oid)
  FROM pg_constraint k
  JOIN pg_class f ON f.oid = k.confrelid
  JOIN pg_namespace n ON n.oid = f.relnamespace
 WHERE k.contype = 'f' AND n.nspname = 'test'
   AND f.relname IN ('msbunrui', 'msbkbn', 'msstaff', 'msstore', 'mshaisou', 'mshokuri', 'mshktime', 'msbuntype', 'msggroup', 'mssystem')
UNION ALL SELECT '3 中身', 'msbunrui', to_jsonb(b)::text FROM test.msbunrui b WHERE b.id IN (1, 2)
UNION ALL SELECT '3 中身', 'msstaff', jsonb_build_object('id', s.id, 'code', s.code, 'sei', s.sei, 'mei', s.mei, 'sort', s.sort)::text FROM test.msstaff s WHERE s.id IN (1, 2)
UNION ALL SELECT '3 中身', 'msstore', jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name, 'subname', s.subname, 'sort', s.sort, 'del', s.del)::text FROM test.msstore s WHERE s.id IN (1, 2)
UNION ALL SELECT '3 中身', 'mshaisou', to_jsonb(h)::text FROM test.mshaisou h WHERE h.id IN (1, 2)
UNION ALL SELECT '3 中身', 'mshokuri', to_jsonb(h)::text FROM test.mshokuri h WHERE h.id IN (1, 2)
UNION ALL SELECT '3 中身', 'mshktime', to_jsonb(h)::text FROM test.mshktime h WHERE h.id IN (1, 2)
UNION ALL SELECT '3 中身', 'trnumber', to_jsonb(t)::text FROM test.trnumber t WHERE t.id IN (1, 2)
UNION ALL SELECT '3 中身', 'msggroup（ID 1 の 00TMP と ID 2）', to_jsonb(g)::text FROM test.msggroup g WHERE g.id = 2 OR (g.id = 1 AND trim(g.code) = '00TMP')
ORDER BY 1, 2, 3;
