-- =====================================================================
-- コード付け替え（画面は /mstrecode。kaizen マスタ 29・堀さん）
--
--   商品コード・顧客コード・仕入先コードを別のコードに変える（マスタと、すべての伝票・在庫・棚卸）。
--   顧客コードは、複数の顧客を 1 つにまとめる（統合）こともできる。
--
--   fcode_check  : 件数と、できない理由（kbn = 'ng'）・注意（kbn = 'warn'）を返す。何も変えない
--   fcode_change : 実行する。全部を 1 つのトランザクションで行い、途中でエラーになったら何も変わらない
--     p_kind  'goods' 商品 / 'member' 顧客 / 'vendor' 仕入先 / 'merge' 顧客の統合
--     p_from  今のコード（'merge' はカンマ区切りで複数）
--     p_to    新しいコード（'merge' は残す顧客のコード）
--
--   ・付け替え（goods / member / vendor）の新しいコードは、まだ使っていないものだけ
--     （在庫・棚卸・単価が 2 つの商品で混ざるため）
--   ・統合: 残す顧客のマスタの内容（名前・請求の条件など）はそのまま。まとめる顧客は削除済（del）にして、備考にまとめ先を書く。
--     住所は、残す顧客に同じ住所があればそれを使い、無ければ枝番を付け直して移す（伝票の納品先・依頼主の枝番も合わせる）。
--     請求伝票の締め日が重なる・前回請求額の引き継ぎが正しくできないときは、統合できない
--   ・操作ログ（tropelog）に 1 件残す。過去の操作ログの文章の中のコードは変えない
--   ・コードの列の外部キーは、付け替えの最後にまとめて確かめるようにする（ふだんの動きは変わらない）（3.）
--   ・実行中は、対象の表のトリガー（操作ログ・請求済の保護・加工指示の連番の付け直しなど）を動かさない（3.）
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する。何度実行してもよい
--   時間切れになるときは、Statement timeout を 120 にする
--   対象の表にトリガーや外部キーを作る SQL（操作ログなど）をあとで流し直したら、この SQL も流し直す（忘れると実行時に止まる）
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

-- 関数の戻り値の型（Hasura の関数は、Track した表の行を返す必要がある。行は入らない）
CREATE TABLE IF NOT EXISTS tcodechg (
    seq   integer
  , kbn   text     -- 'cnt' 件数 / 'ng' できない理由 / 'warn' 注意
  , label text     -- 対象の名前、または理由の文
  , cnt   integer
);

-- ---------------------------------------------------------------------
-- 1. コードが入っている表と列（msroyitem.gcodes はカンマ区切りなので、関数の中で別に扱う）
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fcode_cols(p_kind text)
RETURNS TABLE(seq integer, tbl text, col text, label text, cond text) AS $$
  SELECT v.seq, v.tbl, v.col, v.label, v.cond
    FROM (VALUES
      ('goods',   1, 'msgoods',      'gcode',  '商品マスタ', ''),
      ('goods',   2, 'msgoods',      'hgcode', '商品マスタ（加工前品番）', ''),
      ('goods',   3, 'msgtanka',     'gcode',  '商品価格', ''),
      ('goods',   4, 'msgsptnk',     'gcode',  '特別単価', ''),
      ('goods',   5, 'msgzai',       'gcode',  'セット構成（セットの品番）', ''),
      ('goods',   6, 'msgzai',       'zcode',  'セット構成（構成品）', ''),
      ('goods',   8, 'msuriminashi', 'gcode',  '売上報告の設定', ''),
      ('goods',   9, 'mszaikoex',    'gcode',  '在庫連携の除外品', ''),
      ('goods',  10, 'trjyumei',     'gcode',  '受注明細', ''),
      ('goods',  11, 'trjyumzai',    'gcode',  '受注明細の構成品', ''),
      ('goods',  12, 'trkeep',       'gcode',  '出荷キープ', ''),
      ('goods',  13, 'trhatmei',     'gcode',  '発注明細', ''),
      ('goods',  14, 'trsiimei',     'gcode',  '仕入明細', ''),
      ('goods',  15, 'trhgnden',     'gcode',  '発注外入荷伝票', ''),
      ('goods',  16, 'trmovden',     'gcode',  '移動伝票', ''),
      ('goods',  17, 'trtenden',     'gcode',  '展開伝票', ''),
      ('goods',  18, 'trchoden',     'gcode',  '在庫調整伝票', ''),
      ('goods',  19, 'trkakomei',    'gcode',  '加工指示', ''),
      ('goods',  20, 'trtreat',      'gcode',  '顧客対応の記録', ''),
      ('goods',  21, 'trzaiko',      'gcode',  '在庫の増減', ''),
      ('goods',  22, 'trgtana',      'gcode',  '棚卸', ''),
      ('goods',  23, 'trtanaent',    'gcode',  '棚卸の入力', ''),
      ('member',  1, 'msmember',     'mcode',  '顧客マスタ', ''),
      ('member',  2, 'msmember',     'scde',   '顧客マスタ（請求先）', ''),
      ('member',  3, 'msmember',     'sscode', '顧客マスタ（請求書の送付先）', ''),
      ('member',  4, 'msmadr',       'mcode',  '顧客の住所', ''),
      ('member',  5, 'mskako',       'mcode',  '加工指示のひな形', ''),
      ('member',  6, 'msroymem',     'mcode',  'ロイヤリティの設定', ''),
      ('member', 10, 'trjyuden',     'mcode',  '受注伝票（受注先）', ''),
      ('member', 11, 'trjyuden',     'scde',   '受注伝票（請求先）', ''),
      ('member', 12, 'trjyuden',     'ncode',  '受注伝票（納品先）', ''),
      ('member', 13, 'trseikyu',     'mcode',  '請求伝票', ''),
      ('member', 14, 'trnyusub',     'mcode',  '入金伝票', ''),
      ('member', 15, 'trnyusub',     'code',   '入金伝票（入金した人）', ''),
      ('member', 16, 'trmisyu',      'mcode',  '未収の記録', ''),
      ('member', 17, 'trkako',       'mcode',  '加工指示', ''),
      ('member', 18, 'trtreat',      'mcode',  '顧客対応の記録', ''),
      ('vendor',  1, 'msvendor',     'code',   '仕入先マスタ', ''),
      ('vendor',  2, 'msggroup',     'vcode',  '商品マスタ（仕入先）', ''),
      ('vendor',  3, 'mskako',       'dcode',  '加工指示のひな形（加工先）', ' AND dtype = ''V'''),
      ('vendor', 10, 'trhatden',     'vcode',  '発注伝票', ''),
      ('vendor', 11, 'trsiiden',     'vcode',  '仕入伝票', ''),
      ('vendor', 12, 'trkako',       'dcode',  '加工指示（加工先）', ' AND dtype = ''V''')
    ) v(kind, seq, tbl, col, label, cond)
   WHERE v.kind = CASE p_kind WHEN 'merge' THEN 'member' ELSE p_kind END
     AND to_regclass(v.tbl) IS NOT NULL
   ORDER BY v.seq
$$ LANGUAGE sql STABLE
SET search_path FROM CURRENT;

-- ---------------------------------------------------------------------
-- 2. 確認（何も変えない）
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fcode_check(p_id smallint, p_kind text, p_from text, p_to text)
RETURNS SETOF tcodechg AS $$
DECLARE
  r record;
  v_from text[];
  v_to text := trim(coalesce(p_to, ''));
  v_all text[];
  v_name text := CASE p_kind WHEN 'goods' THEN '商品' WHEN 'vendor' THEN '仕入先' ELSE '顧客' END;
  v_mtbl text := CASE p_kind WHEN 'goods' THEN 'msgoods' WHEN 'vendor' THEN 'msvendor' ELSE 'msmember' END;
  v_mcol text := CASE p_kind WHEN 'goods' THEN 'gcode' WHEN 'vendor' THEN 'code' ELSE 'mcode' END;
  v_n bigint;
  v_b boolean;
  v_t text;
  v_used text[] := '{}';
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('goods', 'member', 'vendor', 'merge') THEN
    RETURN QUERY SELECT 0, 'ng'::text, '種類が正しくありません'::text, 0;
    RETURN;
  END IF;
  SELECT coalesce(array_agg(DISTINCT trim(x)), '{}') INTO v_from
    FROM unnest(string_to_array(coalesce(p_from, ''), ',')) x WHERE trim(x) <> '';
  IF cardinality(v_from) = 0 OR v_to = '' THEN
    RETURN QUERY SELECT 0, 'ng'::text, 'コードを入れてください'::text, 0;
    RETURN;
  END IF;
  IF p_kind <> 'merge' AND cardinality(v_from) > 1 THEN
    RETURN QUERY SELECT 0, 'ng'::text, '付け替えは 1 つずつ行ってください'::text, 0;
    RETURN;
  END IF;
  IF v_to = ANY (v_from) THEN
    RETURN QUERY SELECT 0, 'ng'::text, ('今のコードと新しいコードが同じです（' || v_to || '）')::text, 0;
    RETURN;
  END IF;
  IF v_to ~ '[[:space:],*%''"\\]' THEN
    RETURN QUERY SELECT 0, 'ng'::text, 'コードに使えない文字（空白・カンマ・* など）が入っています'::text, 0;
    RETURN;
  END IF;

  -- 今のコードがマスタにあるか
  FOREACH v_t IN ARRAY v_from LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE id = $1 AND %I = $2)', v_mtbl, v_mcol) INTO v_b USING p_id, v_t;
    IF NOT v_b THEN
      RETURN QUERY SELECT 1, 'ng'::text, (v_name || 'コード ' || v_t || ' はマスタにありません')::text, 0;
    END IF;
  END LOOP;

  -- 件数と、新しいコードが使われていないか
  FOR r IN SELECT * FROM fcode_cols(p_kind) LOOP
    EXECUTE format('SELECT count(*) FROM %I WHERE id = $1 AND %I = ANY ($2)%s', r.tbl, r.col, r.cond) INTO v_n USING p_id, v_from;
    RETURN QUERY SELECT 100 + r.seq, 'cnt'::text, r.label, v_n::integer;
    IF p_kind <> 'merge' THEN
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE id = $1 AND %I = $2%s)', r.tbl, r.col, r.cond) INTO v_b USING p_id, v_to;
      IF v_b THEN
        v_used := v_used || r.label;
      END IF;
    END IF;
  END LOOP;
  IF cardinality(v_used) > 0 THEN
    RETURN QUERY SELECT 2, 'ng'::text, ('新しいコード ' || v_to || ' は、もう使われています（' || array_to_string(v_used, '、') || '）。'
      || CASE WHEN p_kind = 'member' THEN '2 つの顧客をまとめるときは「顧客の統合」を使ってください' ELSE '使っていないコードを入れてください' END)::text, 0;
  END IF;

  IF p_kind = 'goods' AND to_regclass('msroyitem') IS NOT NULL THEN
    SELECT count(*) INTO v_n FROM msroyitem i
     WHERE i.id = p_id AND EXISTS (SELECT 1 FROM unnest(string_to_array(i.gcodes, ',')) x WHERE trim(x) = v_from[1]);
    RETURN QUERY SELECT 107, 'cnt'::text, 'ロイヤリティの設定'::text, v_n::integer;
    SELECT string_agg(DISTINCT i.org || ' の ' || trim(x), '、') INTO v_t
      FROM msroyitem i, unnest(string_to_array(i.gcodes, ',')) x
     WHERE i.id = p_id AND trim(x) LIKE '%*'
       AND starts_with(v_from[1], rtrim(trim(x), '*')) AND NOT starts_with(v_to, rtrim(trim(x), '*'));
    IF v_t IS NOT NULL THEN
      RETURN QUERY SELECT 50, 'warn'::text, ('ロイヤリティの対象から外れます（' || v_t || ' に、新しいコードが当てはまりません）')::text, 0;
    END IF;
  END IF;

  IF p_kind = 'merge' THEN
    SELECT count(*) INTO v_n FROM msmember m WHERE m.id = p_id AND m.mcode = v_to AND m.del IS NOT TRUE;
    IF v_n = 0 THEN
      RETURN QUERY SELECT 1, 'ng'::text, ('残す顧客 ' || v_to || ' はマスタに無いか、削除済です')::text, 0;
    END IF;
    v_all := v_from || v_to;
    -- 同じ締め日の請求伝票は、1 つの顧客に 2 つ持てない
    SELECT to_char(max(q.sday), 'YYYY/MM/DD') INTO v_t
      FROM (SELECT s.sday FROM trseikyu s WHERE s.id = p_id AND s.mcode = ANY (v_all) AND s.del IS NOT TRUE
             GROUP BY s.sday HAVING count(*) > 1) q;
    IF v_t IS NOT NULL THEN
      RETURN QUERY SELECT 3, 'ng'::text, ('同じ締め日の請求伝票があるので、統合できません（いちばん新しいものは ' || v_t || ' 締め）')::text, 0;
    ELSE
      -- 次の締めの「前回請求額」は、いちばん新しい請求伝票から取る。ほかの顧客に残高があると、引き継げない
      SELECT string_agg(l.mcode || '（' || to_char(l.sday, 'YYYY/MM/DD') || ' 締め ' || l.seikyu || ' 円）', '、' ORDER BY l.mcode) INTO v_t
        FROM (SELECT DISTINCT ON (s.mcode) s.mcode::text AS mcode, s.sday, coalesce(s.seikyu, 0) AS seikyu
                FROM trseikyu s WHERE s.id = p_id AND s.mcode = ANY (v_all) AND s.del IS NOT TRUE
               ORDER BY s.mcode, s.sday DESC) l
       WHERE l.seikyu <> 0
         AND l.sday < (SELECT max(s.sday) FROM trseikyu s WHERE s.id = p_id AND s.mcode = ANY (v_all) AND s.del IS NOT TRUE);
      IF v_t IS NOT NULL THEN
        RETURN QUERY SELECT 3, 'ng'::text, ('前回請求額を次の締めに引き継げないので、統合できません: ' || v_t)::text, 0;
      END IF;
    END IF;
    SELECT string_agg(m.mcode, '、' ORDER BY m.mcode) INTO v_t
      FROM msmember m JOIN msmember t ON t.id = m.id AND t.mcode = v_to
     WHERE m.id = p_id AND m.mcode = ANY (v_from)
       AND (coalesce(m.torikbn, false), coalesce(m.sime, 0), trim(coalesce(m.pcode, '')), trim(coalesce(m.tankakbn::text, '')))
           IS DISTINCT FROM
           (coalesce(t.torikbn, false), coalesce(t.sime, 0), trim(coalesce(t.pcode, '')), trim(coalesce(t.tankakbn::text, '')));
    IF v_t IS NOT NULL THEN
      RETURN QUERY SELECT 51, 'warn'::text, ('取引区分・締め日・支払方法・単価区分のどれかが違います（' || v_t || '）。残す顧客の条件になります')::text, 0;
    END IF;
  END IF;
END
$$ LANGUAGE plpgsql STABLE
SET search_path FROM CURRENT;

-- ---------------------------------------------------------------------
-- 3. 対象の表のトリガーを、付け替えの実行中（mwsys.recode = 'on'）だけ動かさないようにする
--    （伝票 1 枚ずつの操作ログ・請求済の伝票の保護・加工指示の連番の付け直し・更新日時の書き換えを止める）
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fcode_triggers()
RETURNS TABLE(trg name, tbl name, def text) AS $$
  SELECT t.tgname, c.relname, pg_get_triggerdef(t.oid)
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
   WHERE NOT t.tgisinternal AND t.tgconstraint = 0
     AND c.relnamespace = (SELECT n.oid FROM pg_namespace n WHERE n.nspname = current_schema())
     AND c.relname::text IN (SELECT k.tbl FROM unnest(ARRAY['goods', 'member', 'vendor']) x, fcode_cols(x) k
                             UNION ALL SELECT 'msroyitem' UNION ALL SELECT 'mskakoposi')
     AND pg_get_triggerdef(t.oid) NOT LIKE '%mwsys.recode%'
$$ LANGUAGE sql STABLE
SET search_path FROM CURRENT;

DO $$
DECLARE
  r record;
  c text := 'current_setting(''mwsys.recode''::text, true) IS DISTINCT FROM ''on''::text';
BEGIN
  FOR r IN SELECT * FROM fcode_triggers() LOOP
    IF r.def LIKE '% WHEN (%' THEN
      r.def := regexp_replace(r.def, ' WHEN \((.*)\) EXECUTE ', ' WHEN ((\1) AND ' || c || ') EXECUTE ');
    ELSE
      r.def := replace(r.def, ' EXECUTE ', ' WHEN (' || c || ') EXECUTE ');
    END IF;
    EXECUTE format('DROP TRIGGER %I ON %I', r.trg, r.tbl);
    EXECUTE r.def;
  END LOOP;
END
$$;

-- コードの列の外部キー（例: 商品価格 → 商品マスタ）のうち、まだ「最後にまとめて確かめる」ようにできないもの。
-- 親と子のコードを順番に変えるので、1 文ごとに確かめられると、途中で必ずエラーになる。
-- ON UPDATE CASCADE などは親と一緒に子も変わるので、そのままでよい
CREATE OR REPLACE FUNCTION fcode_fks()
RETURNS TABLE(con name, tbl name, updtype "char", valid boolean, def text) AS $$
  WITH k AS (SELECT DISTINCT to_regclass(c.tbl)::oid AS rel, c.col
               FROM unnest(ARRAY['goods', 'member', 'vendor']) x, fcode_cols(x) c)
  SELECT f.conname, r.relname, f.confupdtype, f.convalidated, pg_get_constraintdef(f.oid)
    FROM pg_constraint f
    JOIN pg_class r ON r.oid = f.conrelid
   WHERE f.contype = 'f' AND f.conparentid = 0
     AND r.relnamespace = (SELECT n.oid FROM pg_namespace n WHERE n.nspname = current_schema())
     AND (f.confupdtype = 'r' OR f.confupdtype = 'a' AND NOT f.condeferrable)
     AND EXISTS (SELECT 1 FROM k JOIN pg_attribute a ON a.attrelid = k.rel AND a.attname = k.col
                  WHERE a.attrelid = f.conrelid AND a.attnum = ANY (f.conkey)
                     OR a.attrelid = f.confrelid AND a.attnum = ANY (f.confkey))
$$ LANGUAGE sql STABLE
SET search_path FROM CURRENT;

-- ふだんは今までどおり 1 文ごとに確かめる（INITIALLY IMMEDIATE）。fcode_change の中だけ、最後に確かめる
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM fcode_fks() LOOP
    IF r.updtype = 'r' THEN  -- RESTRICT はあとに回せないので、同じ意味の NO ACTION で作り直す
      r.def := regexp_replace(r.def, ' ON UPDATE RESTRICT| NOT DEFERRABLE| DEFERRABLE| INITIALLY (IMMEDIATE|DEFERRED)| NOT VALID', '', 'g');
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I, ADD CONSTRAINT %I %s DEFERRABLE INITIALLY IMMEDIATE%s',
                     r.tbl, r.con, r.con, r.def, CASE WHEN r.valid THEN '' ELSE ' NOT VALID' END);
    ELSE
      EXECUTE format('ALTER TABLE %I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE', r.tbl, r.con);
    END IF;
  END LOOP;
END
$$;

-- 文字の列に入る長さ（長さの決まりが無い列は 2000）
CREATE OR REPLACE FUNCTION fcode_len(p_tbl text, p_col text) RETURNS integer AS $$
  SELECT coalesce((SELECT CASE WHEN a.atttypmod > 4 THEN a.atttypmod - 4 END FROM pg_attribute a
                    WHERE a.attrelid = to_regclass(p_tbl) AND a.attname = p_col), 2000)
$$ LANGUAGE sql STABLE
SET search_path FROM CURRENT;

-- ---------------------------------------------------------------------
-- 4. 実行
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fcode_change(p_id smallint, p_kind text, p_from text, p_to text, p_by text)
RETURNS SETOF tcodechg AS $$
DECLARE
  r record;
  v_rows tcodechg[];
  v_from text[];
  v_to text := trim(coalesce(p_to, ''));
  v_src text;
  v_t text;
  v_key text;
  v_sub text;
  v_old integer[];
  v_new integer[];
  v_next integer;
  v_eda integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('fcode_change'));
  SELECT string_agg(t.tbl || '.' || t.trg, '、') INTO v_t
    FROM (SELECT x.tbl, x.trg FROM fcode_triggers() x UNION ALL SELECT y.tbl, y.con FROM fcode_fks() y) t;
  IF v_t IS NOT NULL THEN
    RAISE EXCEPTION 'コード付け替えの準備が古くなっています。20261223_code_change.sql を流し直してください（%）', v_t;
  END IF;

  SELECT array_agg(c ORDER BY c.seq) INTO v_rows FROM fcode_check(p_id, p_kind, p_from, p_to) c;
  SELECT string_agg(c.label, ' ／ ' ORDER BY c.seq) INTO v_t FROM unnest(v_rows) c WHERE c.kbn = 'ng';
  IF v_t IS NOT NULL THEN
    RAISE EXCEPTION '%', v_t;
  END IF;
  SELECT array_agg(DISTINCT trim(x)) INTO v_from FROM unnest(string_to_array(p_from, ',')) x WHERE trim(x) <> '';
  PERFORM set_config('mwsys.recode', 'on', true);  -- このトランザクションの間だけ
  SET CONSTRAINTS ALL DEFERRED;

  IF p_kind = 'merge' THEN
    FOREACH v_src IN ARRAY v_from LOOP
      -- 住所: 今の枝番（v_old）→ 残す顧客での枝番（v_new）
      v_old := '{}';
      v_new := '{}';
      SELECT greatest(coalesce(max(a.eda), 0), 9) INTO v_next FROM msmadr a WHERE a.id = p_id AND a.mcode = v_to;
      FOR r IN
        WITH adr AS (
          SELECT a.mcode::text AS mcode, a.eda::integer AS eda, coalesce(a.del, false) AS del,
                 regexp_replace(concat_ws('|', coalesce(a.zip, ''), coalesce(a.region, ''), coalesce(a.local, ''), coalesce(a.street, ''),
                   coalesce(a.extend, ''), coalesce(a.extend2, ''), coalesce(a.adrname, ''), coalesce(a.tel, '')), '[[:space:]　]', '', 'g') AS k
            FROM msmadr a WHERE a.id = p_id AND a.mcode IN (v_src, v_to)
        ), used AS (
          SELECT eda FROM adr WHERE mcode = v_src
          UNION SELECT j.nadr::integer FROM trjyuden j WHERE j.id = p_id AND j.ncode = v_src AND j.nadr IS NOT NULL
          UNION SELECT j.iadr::integer FROM trjyuden j WHERE j.id = p_id AND j.mcode = v_src AND j.iadr IS NOT NULL
        )
        SELECT u.eda, (SELECT min(t.eda) FROM adr s JOIN adr t ON t.k = s.k
                        WHERE s.mcode = v_src AND s.eda = u.eda AND t.mcode = v_to AND NOT t.del) AS same
          FROM used u ORDER BY u.eda
      LOOP
        v_eda := r.same;
        IF v_eda IS NULL THEN
          v_next := v_next + 1;
          IF v_next > 9999 THEN  -- いちばん上まで使っているときは、空いている番号を探す
            SELECT min(g) INTO v_next FROM generate_series(10, 9999) g
             WHERE g <> ALL (v_new) AND NOT EXISTS (SELECT 1 FROM msmadr a WHERE a.id = p_id AND a.mcode = v_to AND a.eda = g);
            IF v_next IS NULL THEN
              RAISE EXCEPTION '残す顧客 % の住所の枝番に空きがありません', v_to;
            END IF;
            v_eda := v_next;
            v_next := 9999;
          ELSE
            v_eda := v_next;
          END IF;
          UPDATE msmadr SET mcode = v_to, eda = v_eda WHERE id = p_id AND mcode = v_src AND eda = r.eda;
        END IF;
        v_old := v_old || r.eda;
        v_new := v_new || v_eda;
      END LOOP;
      UPDATE trjyuden j SET iadr = m.n FROM unnest(v_old, v_new) m(o, n)
       WHERE j.id = p_id AND j.mcode = v_src AND j.iadr = m.o AND m.o <> m.n;
      UPDATE trjyuden j SET ncode = v_to, nadr = m.n FROM unnest(v_old, v_new) m(o, n)
       WHERE j.id = p_id AND j.ncode = v_src AND j.nadr = m.o;

      -- 加工指示のひな形: 同じ番号があれば付け直す（位置の行は外部キーで一緒に変わる）
      IF to_regclass('mskako') IS NOT NULL THEN
        FOR r IN SELECT k.grpcode, k.ptn FROM mskako k WHERE k.id = p_id AND k.mcode = v_src ORDER BY k.grpcode, k.ptn LOOP
          UPDATE mskako k SET mcode = v_to
               , ptn = CASE WHEN EXISTS (SELECT 1 FROM mskako t WHERE t.id = p_id AND t.grpcode = r.grpcode AND t.mcode = v_to AND t.ptn = r.ptn)
                            THEN (SELECT max(t.ptn) + 1 FROM mskako t WHERE t.id = p_id AND t.grpcode = r.grpcode AND t.mcode IN (v_src, v_to))
                            ELSE k.ptn END
           WHERE k.id = p_id AND k.grpcode = r.grpcode AND k.mcode = v_src AND k.ptn = r.ptn;
        END LOOP;
      END IF;
      -- ロイヤリティの設定: 納品先の枝番を合わせ、残す顧客と同じ行になるものは消す（二重に数えないため）
      IF to_regclass('msroymem') IS NOT NULL THEN
        UPDATE msroymem y SET eda = m.n::text FROM unnest(v_old, v_new) m(o, n)
         WHERE y.id = p_id AND y.mcode = v_src AND y.eda = m.o::text;
        DELETE FROM msroymem s USING msroymem t
         WHERE s.id = p_id AND t.id = p_id AND s.mcode = v_src AND t.mcode = v_to AND s.org = t.org AND s.kind = t.kind
           AND s.eda IS NOT DISTINCT FROM t.eda AND s.pcode IS NOT DISTINCT FROM t.pcode;
      END IF;

      -- ほかの表
      FOR r IN SELECT * FROM fcode_cols(p_kind) c WHERE NOT (c.tbl = 'msmember' AND c.col = 'mcode') AND c.tbl NOT IN ('msmadr', 'mskako') LOOP
        EXECUTE format('UPDATE %I SET %I = $3 WHERE id = $1 AND %I = $2%s', r.tbl, r.col, r.col, r.cond) USING p_id, v_src, v_to;
      END LOOP;

      -- 通販サイトの会員ID（カンマ区切り）は、残す顧客に足す
      UPDATE msmember t
         SET webid = (SELECT string_agg(DISTINCT trim(x), ',')
                        FROM msmember m, unnest(string_to_array(m.webid, ',')) x
                       WHERE m.id = p_id AND m.mcode IN (v_src, v_to) AND trim(x) <> '')
       WHERE t.id = p_id AND t.mcode = v_to
         AND EXISTS (SELECT 1 FROM msmember m WHERE m.id = p_id AND m.mcode = v_src AND trim(coalesce(m.webid, '')) <> '');
      UPDATE msmember m
         SET del = true, webid = NULL, updated_at = now(), updated_by = p_by
           , memo = left('【統合】' || to_char(now() AT TIME ZONE 'Asia/Tokyo', 'YYYY/MM/DD') || ' 顧客 ' || v_to || ' にまとめました' || coalesce(E'\n' || nullif(m.memo, ''), ''),
                         fcode_len('msmember', 'memo'))
       WHERE m.id = p_id AND m.mcode = v_src;
      UPDATE msmember SET updated_at = now(), updated_by = p_by WHERE id = p_id AND mcode = v_to;
    END LOOP;
  ELSE
    v_src := v_from[1];
    FOR r IN SELECT * FROM fcode_cols(p_kind) LOOP
      EXECUTE format('UPDATE %I SET %I = $3 WHERE id = $1 AND %I = $2%s', r.tbl, r.col, r.col, r.cond) USING p_id, v_src, v_to;
    END LOOP;
    IF p_kind = 'goods' AND to_regclass('msroyitem') IS NOT NULL THEN
      UPDATE msroyitem i
         SET gcodes = (SELECT string_agg(CASE WHEN trim(x) = v_src THEN v_to ELSE trim(x) END, ',' ORDER BY n)
                         FROM unnest(string_to_array(i.gcodes, ',')) WITH ORDINALITY u(x, n))
       WHERE i.id = p_id AND EXISTS (SELECT 1 FROM unnest(string_to_array(i.gcodes, ',')) x WHERE trim(x) = v_src);
    END IF;
  END IF;

  -- 操作ログ: マスタ・棚卸の過去の記録を新しいコードで引けるようにして、付け替えの記録を残す
  --   extype 12 棚卸（keycode = 商品）/ 13 顧客マスタ / 14 商品マスタ（keycode = 商品グループ、subkeycd = 商品）/ 15 仕入先マスタ
  v_key := v_to;
  IF p_kind = 'goods' THEN
    UPDATE tropelog SET keycode = v_to WHERE id = p_id AND extype = '12' AND keycode = ANY (v_from);
    SELECT g.code INTO v_key FROM msgoods g WHERE g.id = p_id AND g.gcode = v_to;
    UPDATE tropelog SET subkeycd = v_to WHERE id = p_id AND extype = '14' AND keycode = v_key AND subkeycd = ANY (v_from);
    v_sub := v_to;
  ELSE
    UPDATE tropelog SET keycode = v_to
     WHERE id = p_id AND extype = CASE p_kind WHEN 'vendor' THEN '15' ELSE '13' END AND keycode = ANY (v_from);
    v_sub := array_to_string(v_from, ',');
  END IF;
  SELECT string_agg(c.label || ' ' || c.cnt, ', ' ORDER BY c.seq) INTO v_t FROM unnest(v_rows) c WHERE c.kbn = 'cnt' AND c.cnt > 0;
  INSERT INTO tropelog (id, keycode, subkeycd, extype, memo, created_by)
  VALUES (p_id, coalesce(v_key, v_to), left(v_sub, fcode_len('tropelog', 'subkeycd')), CASE p_kind WHEN 'goods' THEN '14' WHEN 'vendor' THEN '15' ELSE '13' END,
          left(CASE WHEN p_kind = 'merge' THEN '顧客の統合 ' ELSE 'コード付け替え ' END || array_to_string(v_from, ',') || '→' || v_to || '（' || coalesce(v_t, '') || '）', fcode_len('tropelog', 'memo')),
          coalesce(p_by, ''));

  SET CONSTRAINTS ALL IMMEDIATE;  -- ここで外部キーをまとめて確かめる（合わなければエラーで、全部取り消し）
  PERFORM set_config('mwsys.recode', '', true);
  RETURN QUERY SELECT c.* FROM unnest(v_rows) c WHERE c.kbn <> 'ng';
END
$$ LANGUAGE plpgsql VOLATILE
SET search_path FROM CURRENT;

-- ---------------------------------------------------------------------
-- Hasura 側の設定（test・public とも）
--   1. Reload metadata
--   2. 表 tcodechg を Track し、staff に select 権限（Without any checks・すべての列）を付ける
--   3. 関数 fcode_check を Track する（Track as Query）
--   4. 関数 fcode_change を Track する（Track as Mutation）。開いて Permissions で staff を許可する
--   fcode_cols・fcode_triggers・fcode_fks・fcode_len は Track しない
--
-- 確認用（対象に入れていない表に、コードらしい列が無いか。結果に出た表は、付け替えの対象にするか確かめる）:
--   SELECT c.table_name, string_agg(c.column_name, ', ') FROM information_schema.columns c
--     JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
--    WHERE c.table_schema = 'test' AND c.column_name IN ('gcode', 'hgcode', 'zcode', 'mcode', 'scde', 'sscode', 'ncode', 'vcode')
--      AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['goods', 'member', 'vendor']) x, test.fcode_cols(x) k WHERE k.tbl = c.table_name AND k.col = c.column_name)
--    GROUP BY 1 ORDER BY 1;
-- ---------------------------------------------------------------------
