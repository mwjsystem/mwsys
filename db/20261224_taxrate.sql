-- =====================================================================
-- 商品の単価マスタ（msgtanka）の消費税率を、8% 以外はすべて 10% にする（2026-12-19 ユーザー決定）
--
--   現行システムでは、税率が空のとき 10% とみなしていた。新システムは 0 を 0% として計算するので、
--   税率が 0 の商品を受注すると消費税が 0 円になっていた。
--     8・8.00・0.08（8% の入れ間違い。36JMM81301-WAKEA の 1 件） → 8
--     それ以外（空・0・0.00・10.00・1 など）                      → 10
--   書き方も 8 / 10 にそろえる（画面の選択肢・請求書の税率別の内訳は '8' / '10' と比べているため）。
--   両社（id 1・2）・過去の適用開始日の行も直す。
--   受注・発注・仕入の伝票は変えない（移行した伝票の税率は、その時の消費税額と合っている）。
--
-- 適用方法: Hasura コンソール > Data > SQL（Statement timeout は 120）で、
--           search_path を test / public に切り替えて 1 回ずつ実行する。何度流してもよい。
--   次の移行からは db/migration/04_goods.sql が同じ直しをする。
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

BEGIN;

-- 直す前の値の控え（戻すとき用。確認が済んだら DROP TABLE してよい）
CREATE TABLE IF NOT EXISTS bak_msgtanka_taxrate (
  id smallint, gcode text, day date, taxrate text, saved_at timestamptz DEFAULT now()
);
INSERT INTO bak_msgtanka_taxrate (id, gcode, day, taxrate)
SELECT id, gcode, day, taxrate::text FROM msgtanka
 WHERE taxrate::text IS DISTINCT FROM
       CASE WHEN trim(taxrate::text) ~ '^(8(\.0*)?|0?\.080*)$' THEN '8' ELSE '10' END;

-- 商品の履歴（tropelog）に数万行残さないよう、直す間だけトリガーを止める
ALTER TABLE msgtanka DISABLE TRIGGER USER;
UPDATE msgtanka
   SET taxrate = CASE WHEN trim(taxrate::text) ~ '^(8(\.0*)?|0?\.080*)$' THEN '8' ELSE '10' END
 WHERE taxrate::text IS DISTINCT FROM
       CASE WHEN trim(taxrate::text) ~ '^(8(\.0*)?|0?\.080*)$' THEN '8' ELSE '10' END;
ALTER TABLE msgtanka ENABLE TRIGGER USER;

COMMIT;

-- 確認: 税率が 8 と 10 だけになっていること
SELECT id AS 会社, taxrate AS 消費税率, count(*) AS 件数 FROM msgtanka GROUP BY id, taxrate ORDER BY id, taxrate;

-- 戻すとき（必要な場合だけ）:
--   ALTER TABLE msgtanka DISABLE TRIGGER USER;
--   UPDATE msgtanka t SET taxrate = b.taxrate
--     FROM (SELECT DISTINCT ON (id, gcode, day) * FROM bak_msgtanka_taxrate ORDER BY id, gcode, day, saved_at) b
--    WHERE t.id = b.id AND t.gcode = b.gcode AND t.day = b.day;
--   ALTER TABLE msgtanka ENABLE TRIGGER USER;
