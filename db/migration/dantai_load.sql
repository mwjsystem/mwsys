\encoding UTF8
-- =====================================================================
-- 商品の団体組織（msgoods.dantai）と、その名前（msbunrui kubun = dantai）を現行の CSV から入れる（マーシャル・ID 1）
--
-- 実行例（CSV を置いたフォルダに移ってから実行する。-f はこのファイルのパス）:
--   cd C:\temp\dantai
--   psql -X -v schema=test -f C:\vagrant\v16\src\db\migration\dantai_load.sql
--   まず確認だけ（更新しない）: -v dry=1 を付ける
--   CSV が UTF-8 のとき: -v enc=UTF8 を付ける（付けなければ Shift_JIS）
--   test を確かめてから、-v schema=public でもう 1 回流す
--
-- 前提: 20261221_msgoods_dantai.sql を、同じ schema で実行済み
--       CSV: dantai_goods.csv（oracle/dantai_goods.sql）、dantai_name.csv（oracle/dantai_name.sql）。どちらもヘッダ付き
--
-- 行うこと（1 つのトランザクション。何度流してもよい）
--   ・CSV にある商品の dantai を現行の値にする。CSV に無い商品（現行で空）は変えない
--   ・名前を msbunrui に入れる（ある値は名前を直す）。商品で使っていて名前の無い値は、値をそのまま名前にする
--   商品の履歴（操作ログ）のトリガーは、このトランザクションの中だけ止める
-- =====================================================================
\set ON_ERROR_STOP on
\if :{?schema}
\else
  \echo '-v schema=test か -v schema=public を指定してください'
  \quit
\endif
\if :{?dry}
\else
  \set dry 0
\endif
\if :{?enc}
\else
  \set enc SJIS
\endif

BEGIN;
SET LOCAL search_path TO :"schema";

CREATE TEMP TABLE dt_goods (gcode text, dantai text) ON COMMIT DROP;
CREATE TEMP TABLE dt_name (value text, viewval text) ON COMMIT DROP;
\encoding :enc
\copy dt_goods FROM 'dantai_goods.csv' WITH (FORMAT csv, HEADER true)
\copy dt_name FROM 'dantai_name.csv' WITH (FORMAT csv, HEADER true)
\encoding UTF8

UPDATE dt_goods SET gcode = upper(btrim(gcode)), dantai = nullif(btrim(dantai), '');
UPDATE dt_name SET value = btrim(value), viewval = nullif(btrim(viewval), '');
DELETE FROM dt_goods WHERE dantai IS NULL;

-- 名前（先に入れる）
UPDATE msbunrui b SET viewval = n.viewval
  FROM dt_name n
 WHERE b.id = 1 AND b.kubun = 'dantai' AND b.value = n.value AND n.viewval IS NOT NULL AND b.viewval IS DISTINCT FROM n.viewval;
INSERT INTO msbunrui (id, kubun, value, viewval)
SELECT 1, 'dantai', v.value, coalesce(max(v.viewval), v.value)
  FROM (SELECT value, viewval FROM dt_name UNION ALL SELECT DISTINCT dantai, NULL::text FROM dt_goods) v
 WHERE NOT EXISTS (SELECT 1 FROM msbunrui b WHERE b.id = 1 AND b.kubun = 'dantai' AND b.value = v.value)
 GROUP BY v.value;

-- 商品
ALTER TABLE msgoods DISABLE TRIGGER USER;
UPDATE msgoods g SET dantai = d.dantai
  FROM dt_goods d
 WHERE g.id = 1 AND g.gcode = d.gcode AND g.dantai IS DISTINCT FROM d.dantai;
ALTER TABLE msgoods ENABLE TRIGGER USER;

-- 確認
SELECT '1 CSV の商品' AS 項目, count(*) AS 件数 FROM dt_goods
UNION ALL SELECT '2 団体組織の入った商品', count(*) FROM msgoods WHERE id = 1 AND dantai IS NOT NULL
UNION ALL SELECT '3 新システムに無い商品（とばした）', count(*) FROM dt_goods d WHERE NOT EXISTS (SELECT 1 FROM msgoods g WHERE g.id = 1 AND g.gcode = d.gcode)
UNION ALL SELECT '4 名前の数', count(*) FROM msbunrui WHERE id = 1 AND kubun = 'dantai'
UNION ALL SELECT '5 BARRA（405）の商品', count(*) FROM msgoods WHERE id = 1 AND dantai = '405'
UNION ALL SELECT '6 在庫一覧の BARRA（zh_barra）', count(*) FROM msgoods WHERE id = 1 AND zh_barra
ORDER BY 1;
SELECT b.value AS 値, b.viewval AS 名前, (SELECT count(*) FROM msgoods g WHERE g.id = 1 AND g.dantai = b.value) AS 商品数
  FROM msbunrui b WHERE b.id = 1 AND b.kubun = 'dantai' ORDER BY b.value;

\if :dry
  ROLLBACK;
  \echo '*** dry=1: ROLLBACK しました（何も変わっていません） ***'
\else
  COMMIT;
\endif
