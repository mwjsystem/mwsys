-- =====================================================================
-- 顧客マスタの入金予定（msmember.pcode）が未設定の顧客に、最新の受注伝票の入金予定を入れる（2026-12-20 ユーザー決定）
--
--   ・対象は、入金予定が空か 0 の顧客だけ。値が入っている顧客は変えない
--   ・受注伝票は、取消・返品を除き、入金予定が入っているもののうち、受注日・伝票番号の新しい 1 件
--     （受注日が未来の伝票は入力間違いとみて、ほかに伝票が無いときだけ使う）
--   ・操作ログには残さない。更新日時も変えない
--   ・移行では db/migration/03_member.sql が同じことをするので、この SQL は、今のデータにすぐ入れたいときだけ流す
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する。
--           Statement timeout を 120 にする。何度流してもよい。Hasura の権限は変えなくてよい
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

BEGIN;

ALTER TABLE msmember DISABLE TRIGGER USER;
UPDATE msmember m
   SET pcode = l.pcode
  FROM (SELECT DISTINCT ON (j.id, j.mcode) j.id, j.mcode, trim(j.pcode) AS pcode
          FROM trjyuden j
         WHERE j.del IS NOT TRUE AND coalesce(j.denku, 0) = 0 AND j.mcode IS NOT NULL
           AND coalesce(trim(j.pcode), '') NOT IN ('', '0')
         ORDER BY j.id, j.mcode, (j.day > current_date), j.day DESC, j.denno DESC) l
 WHERE m.id = l.id AND m.mcode = l.mcode
   AND coalesce(trim(m.pcode), '') IN ('', '0');
ALTER TABLE msmember ENABLE TRIGGER USER;

COMMIT;

-- 確認: 未設定のまま残るのは、受注伝票の無い顧客など。Amazon（408223）は 1 になる
SELECT id AS 会社, count(*) AS 顧客, count(*) FILTER (WHERE coalesce(trim(pcode), '') IN ('', '0')) AS 未設定のまま,
       max(pcode) FILTER (WHERE id = 1 AND mcode = '408223') AS "Amazonの入金予定"
  FROM msmember WHERE NOT del GROUP BY id ORDER BY id;
