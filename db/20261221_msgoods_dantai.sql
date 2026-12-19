-- =====================================================================
-- 商品マスタ（msgoods）に「団体組織」（dantai）の列を足す（現行の GOODS.FCODE2。名前は FREECD の区分 202）
--
--   使うところ: 商品マスタの明細、ファイル出力（442・443・446・448・450・620 の絞り込み）
--
-- 順番
--   1. このファイルを、Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する
--      （何度実行してもよい）
--   2. Hasura の Permissions: msgoods の select・insert・update に dantai を足す（vgtext と同じロール。test・public とも）
--      ※ 画面（商品マスタ）は dantai を読むので、push の前に test・public の両方で 1 と 2 を済ませておくこと
--   3. 現行の値を入れる: migration/oracle/dantai_goods.sql と dantai_name.sql で CSV を出し、migration/dantai_load.sql を流す
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

ALTER TABLE msgoods ADD COLUMN IF NOT EXISTS dantai varchar(6);
COMMENT ON COLUMN msgoods.dantai IS '団体組織（msbunrui kubun = dantai。現行の GOODS.FCODE2）';

-- 分類マスタの区分（値と名前は 3 で msbunrui に入れる）
INSERT INTO msbkbn (kubun, name, memo)
SELECT 'dantai', '団体組織', '商品マスタの団体組織（現行の商品フリーコード２）'
 WHERE NOT EXISTS (SELECT 1 FROM msbkbn WHERE kubun = 'dantai');

-- 確認
SELECT (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'msgoods' AND column_name = 'dantai') AS "列（1 なら有り）",
       (SELECT count(*) FROM msbkbn WHERE kubun = 'dantai') AS "区分（1 なら有り）";
