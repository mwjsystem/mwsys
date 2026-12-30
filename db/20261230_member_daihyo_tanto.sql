-- =====================================================================
-- 顧客マスタ（msmember）に、代表者名（daihyo）とご担当者（tanto）の列を足す（改善要望 その他 63）
--
--   ・使うところ: 顧客マスタの画面だけ。先方の担当者で、社内の内勤担当（tcode）・営業担当（tcode1）とは別
--   ・現行の代表者名（MEMBER.FMEMO2）・ご担当者（FMEMO3）は、これまでの移行では得意先名２（FMEMO1）とつないで
--     マスタ備考（memo）に入れていた。この SQL は列を足すだけで、値は次の移行（member_1.sql・member_2.sql → 03_member.sql）で分けて入る
--   ・移行（db/migration/03_member.sql）は、この 2 列も現行の値で上書きする。移行の前に、test・public の両方で流しておくこと
--
-- 順番
--   1. このファイルを、Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する
--      （何度実行してもよい）
--   2. Settings > Reload metadata
--   3. Hasura の Permissions: msmember の select・insert・update に daihyo と tanto を足す
--      （ryoate と同じロール。test・public とも）
--   ※ 画面（顧客マスタ）はこの 2 列を読むので、push の前に test・public の両方で 1～3 を済ませておくこと
--     （済んでいないと、顧客マスタの画面で顧客を開けない）
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

ALTER TABLE msmember ADD COLUMN IF NOT EXISTS daihyo text;
ALTER TABLE msmember ADD COLUMN IF NOT EXISTS tanto  text;
COMMENT ON COLUMN msmember.daihyo IS '代表者（先方）';
COMMENT ON COLUMN msmember.tanto  IS '担当者（先方。社内の担当は tcode・tcode1）';

-- 確認
SELECT table_schema, column_name, data_type
  FROM information_schema.columns
 WHERE table_name = 'msmember' AND column_name IN ('daihyo', 'tanto')
 ORDER BY 1, 2;
