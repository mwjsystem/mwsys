-- =====================================================================
-- 在庫の棚卸ビュー vgstana: 会社 ID 1 だけになっていたのを、すべての会社で使えるようにする
--
--   元のビューは、最新の棚卸を選ぶところが WHERE trgtana.id = 1 に固定されていた。
--   そのため東海堂（id 2）では棚卸の数・日付が NULL になり、画面の在庫数・受注可能数が
--   「全期間の入出庫の合計」になっていた（例: BLC-6 碧南工場が -3,950）。
--   会社は v.id = a.id の結合で絞られるので、固定の条件を外すだけでよい。マーシャル（id 1）の結果は変わらない。
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する。
--   列は変わらないので「Track this」のチェックは不要。何度実行してもよい。
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

CREATE OR REPLACE VIEW vgstana AS
SELECT v.id,
       v.gcode,
       v.gtext,
       v.gskbn,
       v.unit,
       v.tkbn,
       v.code,
       a.day,
       a.tana
  FROM vgcdscd v
  LEFT JOIN (
        SELECT trgtana.id,
               trgtana.tana,
               trgtana.gcode,
               trgtana.day,
               trgtana.scode,
               row_number() OVER (PARTITION BY trgtana.id, trgtana.gcode, trgtana.scode ORDER BY trgtana.day DESC) AS row_num
          FROM trgtana
       ) a ON v.id = a.id AND v.code = a.scode AND v.gcode = a.gcode AND a.row_num = 1;

-- 確認: 会社ごとの、棚卸のある（倉庫 × 商品）の数。test は 1 と 2 の両方が 0 より大きいはず
--       （public の 2 は、東海堂のデータを public に写すまで 0）
SELECT id AS "会社ID", count(*) AS "倉庫×商品", count(day) AS "うち棚卸あり", max(day) AS "最新の棚卸日"
  FROM vgstana
 GROUP BY id
 ORDER BY id;
