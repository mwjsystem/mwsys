-- 商品別順位表（20261222_goodsrank.sql）の、受付日の集計を速くするインデックス。無くても集計はできる
-- Hasura コンソールの SQL は、制限時間（既定 10 秒）を超えると取り消されるので、Statement timeout を 120 にして実行する
-- 作っている間は受注伝票を保存できない（待たされる）ので、業務の無い時間に流す
SET search_path TO test;  -- 本番に適用するときは public に変更

CREATE INDEX IF NOT EXISTS trjyuden_day_idx ON trjyuden (id, day);
