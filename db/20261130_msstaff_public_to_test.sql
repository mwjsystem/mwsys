\encoding UTF8
-- =====================================================================
-- 担当者マスタ（msstaff）を public から test に写す
--
-- 実行例: psql -X -f 20261130_msstaff_public_to_test.sql
--
-- 写し方（全部の会社。1 つのトランザクション）
--   主キーで突き合わせて、public の値で test を上書きする。test に無い行は追加する。
--   test にだけある行は消さずに残す（伝票の担当者から指されているかもしれないため）。最後に一覧を出す。
-- 列は両方のスキーマにある列だけ（並びが違っても列名で当てる）。
-- =====================================================================
\set ON_ERROR_STOP on

-- 写す前の件数
SELECT 'public' AS スキーマ, id AS 会社, count(*) AS 件数 FROM public.msstaff GROUP BY id
UNION ALL
SELECT 'test', id, count(*) FROM test.msstaff GROUP BY id
ORDER BY 1, 2;

BEGIN;

DO $$
DECLARE
  cols text;
  scols text;
  keys text[];
  setc text;
  n bigint;
BEGIN
  SELECT string_agg(format('%I', d.column_name), ', ' ORDER BY d.ordinal_position),
         string_agg(format('s.%I', d.column_name), ', ' ORDER BY d.ordinal_position)
    INTO cols, scols
    FROM information_schema.columns d
   WHERE d.table_schema = 'test' AND d.table_name = 'msstaff'
     AND d.is_generated = 'NEVER' AND d.identity_generation IS NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns s
                  WHERE s.table_schema = 'public' AND s.table_name = 'msstaff' AND s.column_name = d.column_name);

  SELECT array_agg(a.attname ORDER BY array_position(i.indkey, a.attnum)) INTO keys
    FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
   WHERE i.indrelid = 'test.msstaff'::regclass AND i.indisprimary;
  IF keys IS NULL THEN
    RAISE EXCEPTION 'test.msstaff: 主キーがありません';
  END IF;

  SELECT string_agg(format('%1$I = EXCLUDED.%1$I', d.column_name), ', ')
    INTO setc
    FROM information_schema.columns d
   WHERE d.table_schema = 'test' AND d.table_name = 'msstaff' AND d.column_name <> ALL (keys)
     AND d.is_generated = 'NEVER' AND d.identity_generation IS NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns s
                  WHERE s.table_schema = 'public' AND s.table_name = 'msstaff' AND s.column_name = d.column_name);

  EXECUTE format('INSERT INTO test.msstaff AS d (%s) SELECT %s FROM public.msstaff s ON CONFLICT (%s) DO UPDATE SET %s',
    cols, scols, (SELECT string_agg(format('%I', k), ', ') FROM unnest(keys) k), setc);
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'test.msstaff に上書き・追加した行: %', n;
END
$$;

COMMIT;

ANALYZE test.msstaff;

-- 写した後の件数（public と test が同じ数なら、test にだけある行は無い）
SELECT 'public' AS スキーマ, id AS 会社, count(*) AS 件数 FROM public.msstaff GROUP BY id
UNION ALL
SELECT 'test', id, count(*) FROM test.msstaff GROUP BY id
ORDER BY 1, 2;

-- test にだけある担当者（残してあります。要らなければ個別に消してください）
SELECT t.id AS 会社, t.code AS 担当者コード, t.sei, t.mei, t.del
  FROM test.msstaff t
 WHERE NOT EXISTS (SELECT 1 FROM public.msstaff p WHERE p.id = t.id AND p.code = t.code)
 ORDER BY t.id, t.code;
