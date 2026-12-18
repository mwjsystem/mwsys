-- =====================================================================
-- 商品マスタ（msgoods）に「海外品番の商品名」（vgtext）の列を足す（kaizen 2026/12/15 マスタ・堀さん）
--
--   現行は海外品番の商品名を備考に入れていた。新システムでは海外品番（vgcode）の隣の欄に入れる。
--   移行（04_goods.sql）は新システムだけの列を残すので、この列は移行で消えない。
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する。
--   何度実行してもよい（IF NOT EXISTS）。
-- 実行したあと Hasura で:
--   1. Data > msgoods（test・public とも）> Modify で列が見えることを確認（メタデータの再読み込みが要るときは Reload）
--   2. Permissions: msgoods の select・insert・update に vgtext を足す（vgcode と同じロール）
--   ※ 画面（商品マスタ）は vgtext を読むので、push の前に test・public の両方で済ませておくこと
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

ALTER TABLE msgoods ADD COLUMN IF NOT EXISTS vgtext varchar(200);
COMMENT ON COLUMN msgoods.vgtext IS '海外品番の商品名';
