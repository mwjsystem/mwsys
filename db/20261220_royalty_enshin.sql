-- =====================================================================
-- ロイヤリティ: 団体「円心会館」を足す
--
--   enshin  円心会館  半期。中分類 028 の伝票のすべての明細（送料・代引手数料なども）を出し、仕入金額 = 税抜金額 × 率（0.51）を付ける
--                     （現行は SQL の結果の CSV）
--
--   20261129_royalty.sql（テーブル）を実行したあとに実行する。
--   もう一度実行すると、円心会館のマスタは初期データに戻る（ほかの団体はそのまま）。
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する。
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

DELETE FROM msroyorg WHERE id = 1 AND org = 'enshin';
DELETE FROM msroyitem WHERE id = 1 AND org = 'enshin';
DELETE FROM msroymem WHERE id = 1 AND org = 'enshin';

INSERT INTO msroyorg (id, org, seq, name, dest, dest2, regno, bank, bank2, tanto, greet) VALUES
  (1, 'enshin', 150, '円心会館', NULL, NULL, NULL, NULL, NULL, NULL, NULL);

INSERT INTO msroyitem (id, org, grp, seq, name, size, color, gcodes, cond, price, price2, price3, price4, rate, memo) VALUES
  (1, 'enshin', NULL, 10, 'すべての商品', NULL, NULL, '*', NULL, NULL, NULL, NULL, NULL, 0.51, NULL);
