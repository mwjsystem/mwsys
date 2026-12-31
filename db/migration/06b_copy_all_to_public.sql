\encoding UTF8
-- =====================================================================
-- test の会社 1・2 のデータを、画面で入れたテスト入力も含めてそのまま public に移す（リハーサル 2 回目の前に test を残すため。2026-12-31）
--
-- 実行例: psql -X -v ON_ERROR_STOP=1 -f 06b_copy_all_to_public.sql
--
-- 06_copy_to_public.sql との違い
--   ・会社 1 と 2 の両方。出荷キープ・加工指示・未収・仕入チェック・棚卸入力も消すだけでなく写す（06 は消すだけ）
--   ・伝票・在庫・請求・入金・顧客は TRUNCATE する。会社 1・2 以外の行が public にあれば、何もせずに止まる
--   ・仕入先・品目グループ・商品は主キーで上書き・追加（商品グループも test の値にする）
-- 移さないもの: 担当者・倉庫・分類・ロイヤリティなどの設定、操作の記録（tropelog）
-- 採番（trnumber）は test の番号。JAN・送り状（sagawa_*）だけは大きい方（使った番号に戻さないため）
-- 全体で 1 つのトランザクション。最後に test と件数が違えば全部元に戻る。
-- 本稼働の後は使わない（public の伝票を全部消すため）
-- =====================================================================
\set ON_ERROR_STOP on
\timing on
BEGIN;
SET LOCAL lock_timeout = '60s';
SET LOCAL statement_timeout = 0;

CREATE TEMP TABLE c06b (seq int, tbl text, mode text) ON COMMIT DROP;
-- seq の順に入れる（親 → 子）
INSERT INTO c06b VALUES
  ( 1,'msvendor','upsert'), ( 2,'msggroup','upsert'), ( 3,'msgoods','upsert'), ( 4,'msgtanka','upsert'), ( 5,'msgzai','upsert'),
  (10,'msmember','replace'), (11,'msmadr','replace'),
  (20,'trjyuden','replace'), (21,'trjyumei','replace'), (22,'trjyumzai','replace'),
  (30,'trhatden','replace'), (31,'trhatmei','replace'), (32,'trsiiden','replace'), (33,'trsiimei','replace'), (34,'trsiichk','replace'),
  (40,'trmovsub','replace'), (41,'trmovden','replace'), (42,'trtenden','replace'), (43,'trchoden','replace'), (44,'trhgnden','replace'),
  (50,'trgtana','replace'), (51,'trzaiko','replace'), (52,'trtanaent','replace'),
  (60,'trseikyu','replace'), (61,'trseikyusub','replace'), (62,'trnyuden','replace'), (63,'trnyusub','replace'), (64,'trmisyu','replace'),
  (70,'trkeep','replace'), (71,'trkako','replace'), (72,'trkakomei','replace'), (73,'trkakoposi','replace');
CREATE TEMP TABLE r06b (seq int, tbl text, before bigint, src bigint, after bigint) ON COMMIT DROP;

DO $$
DECLARE
  r record; cols text; scols text; keys text[]; setc text; n bigint; b bigint; a bigint; t0 timestamptz;
BEGIN
  FOR r IN SELECT * FROM c06b WHERE mode = 'replace' LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE id IS NULL OR id NOT IN (1, 2)', r.tbl) INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'public.% に会社 1・2 以外の行が % 行あります', r.tbl, n; END IF;
  END LOOP;
  FOR r IN SELECT * FROM c06b ORDER BY seq LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE id IN (1, 2)', r.tbl) INTO b;
    INSERT INTO r06b VALUES (r.seq, r.tbl, b);
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER USER', r.tbl);
  END LOOP;

  EXECUTE (SELECT 'TRUNCATE ' || string_agg(format('public.%I', tbl), ', ') FROM c06b WHERE mode = 'replace');

  FOR r IN SELECT * FROM c06b ORDER BY seq LOOP
    t0 := clock_timestamp();
    SELECT string_agg(format('%I', d.column_name), ', ' ORDER BY d.ordinal_position),
           string_agg(format('s.%I', d.column_name), ', ' ORDER BY d.ordinal_position)
      INTO cols, scols
      FROM information_schema.columns d
      JOIN information_schema.columns s ON s.table_schema = 'test' AND s.table_name = d.table_name AND s.column_name = d.column_name
     WHERE d.table_schema = 'public' AND d.table_name = r.tbl AND d.is_generated = 'NEVER' AND d.identity_generation IS NULL;
    IF r.mode = 'replace' THEN
      EXECUTE format('INSERT INTO public.%1$I (%2$s) SELECT %3$s FROM test.%1$I s WHERE s.id IN (1, 2)', r.tbl, cols, scols);
    ELSE
      SELECT array_agg(x.attname ORDER BY array_position(i.indkey, x.attnum)) INTO keys
        FROM pg_index i JOIN pg_attribute x ON x.attrelid = i.indrelid AND x.attnum = ANY (i.indkey)
       WHERE i.indrelid = to_regclass(format('public.%I', r.tbl)) AND i.indisprimary;
      IF keys IS NULL THEN RAISE EXCEPTION 'public.%: 主キーがありません', r.tbl; END IF;
      SELECT string_agg(format('%1$I = EXCLUDED.%1$I', d.column_name), ', ') INTO setc
        FROM information_schema.columns d
        JOIN information_schema.columns s ON s.table_schema = 'test' AND s.table_name = d.table_name AND s.column_name = d.column_name
       WHERE d.table_schema = 'public' AND d.table_name = r.tbl AND d.is_generated = 'NEVER' AND d.identity_generation IS NULL
         AND d.column_name <> ALL (keys);
      EXECUTE format('INSERT INTO public.%1$I (%2$s) SELECT %3$s FROM test.%1$I s WHERE s.id IN (1, 2) ON CONFLICT (%4$s) DO UPDATE SET %5$s',
        r.tbl, cols, scols, (SELECT string_agg(format('%I', k), ', ') FROM unnest(keys) k), setc);
      IF r.tbl IN ('msgzai', 'msgtanka') THEN  -- test に無い構成品・単価は消す
        EXECUTE format('DELETE FROM public.%1$I d WHERE d.id IN (1, 2) AND NOT EXISTS (SELECT 1 FROM test.%1$I s WHERE %2$s)',
          r.tbl, (SELECT string_agg(format('s.%1$I = d.%1$I', k), ' AND ') FROM unnest(keys) k));
      END IF;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER USER', r.tbl) ;
    EXECUTE format('SELECT count(*) FROM test.%I WHERE id IN (1, 2)', r.tbl) INTO n;
    EXECUTE format('SELECT count(*) FROM public.%I WHERE id IN (1, 2)', r.tbl) INTO a;
    UPDATE r06b SET src = n, after = a WHERE tbl = r.tbl;
    IF n <> a THEN RAISE EXCEPTION '%: 件数が違います（test % / public %）', r.tbl, n, a; END IF;
    RAISE NOTICE '% % 行 % 秒', rpad(r.tbl, 12), a, round(extract(epoch FROM clock_timestamp() - t0)::numeric, 1);
  END LOOP;

  INSERT INTO public.trnumber AS d (id, type, curnum)
  SELECT s.id, s.type, s.curnum FROM test.trnumber s WHERE s.id IN (1, 2)
  ON CONFLICT (id, type) DO UPDATE SET curnum =
    CASE WHEN d.type = 'jan' OR d.type LIKE 'sagawa%' THEN greatest(d.curnum, EXCLUDED.curnum) ELSE EXCLUDED.curnum END;

  PERFORM setval('public.trmisyu_sequ_seq',   greatest((SELECT max(sequ) FROM public.trmisyu),   (SELECT last_value FROM public.trmisyu_sequ_seq)));
  PERFORM setval('public.trtanaent_sequ_seq', greatest((SELECT max(sequ) FROM public.trtanaent), (SELECT last_value FROM public.trtanaent_sequ_seq)));
END
$$;

SELECT tbl AS 表, before AS "public 前", src AS test, after AS "public 後" FROM r06b ORDER BY seq;
SELECT id, type, curnum FROM public.trnumber ORDER BY id, type;
COMMIT;
ANALYZE public.trjyuden, public.trjyumei, public.trjyumzai, public.trzaiko, public.trgtana, public.msmember, public.msmadr,
        public.msgoods, public.msgtanka, public.msgzai, public.msvendor, public.msggroup, public.trnyuden, public.trnyusub,
        public.trseikyu, public.trseikyusub, public.trhatden, public.trhatmei, public.trsiiden, public.trsiimei,
        public.trmovsub, public.trmovden, public.trtenden, public.trchoden, public.trhgnden;
