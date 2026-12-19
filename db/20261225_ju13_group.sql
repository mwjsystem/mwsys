-- =====================================================================
-- JU13（ライトウェイトGI）の M000 だけ別の品番（グループ JU13-M000）になっているのを、JU13 にまとめる
-- （2026-12-19 ユーザー決定。会社 1 だけ）
--   商品コード（JU13-M000-WH など）・価格・在庫・伝票は変わらない。空だったサイズに M000 を入れる。
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する。
--           何度流してもよい。
-- 戻すとき: 商品マスタで JU13-M000 のグループを作り、
--           UPDATE msgoods SET code = 'JU13-M000' WHERE id = 1 AND gcode LIKE 'JU13-M000-%';
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

BEGIN;

UPDATE msgoods SET code = 'JU13', size = coalesce(nullif(trim(size), ''), 'M000')
 WHERE id = 1 AND code = 'JU13-M000'
   AND EXISTS (SELECT 1 FROM msggroup g WHERE g.id = 1 AND g.code = 'JU13');

-- 商品が無くなったグループを消す
DELETE FROM msggroup g
 WHERE g.id = 1 AND g.code = 'JU13-M000'
   AND NOT EXISTS (SELECT 1 FROM msgoods m WHERE m.id = g.id AND m.code = g.code);

COMMIT;

-- 確認: JU13 が 30 商品の 1 行だけになっていること
SELECT code AS 品番, count(*) AS 商品数 FROM msgoods WHERE id = 1 AND code LIKE 'JU13%' GROUP BY code ORDER BY code;