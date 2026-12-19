-- =====================================================================
-- 代引の受注伝票の代引金額（trjyuden.daibiki）に合計金額を入れる（2026-12-19）
--
-- 次の移行からは db/migration/02_after_load.sql の 3d が同じことをする。これは、すでに入っているデータ用。
-- Hasura の SQL 画面で流す。public に流すときは、下の SET LOCAL search_path を public に変える。
--   ・代引 = 配送方法マスタの代引が空でない、または名前に「代」がある配送方法（同梱代・福山代など）
--   ・代引金額が入っている伝票（409150・405482 の回収額、取込・手入力の分）はそのまま
--   ・返品（denku 2）と合計 0 円は入れない。入金済・締め日以前の伝票にも入れる（合計金額は変わらない）
--   ・全部の会社が対象。何度流してもよい
-- =====================================================================
BEGIN;
SET LOCAL search_path TO test;
-- 操作ログを残さない・更新日時を変えない
ALTER TABLE trjyuden DISABLE TRIGGER USER;

UPDATE trjyuden j
   SET daibiki = j.total, daibzei = coalesce(j.taxtotal, 0)
  FROM mshokuri h
 WHERE j.id = h.id AND trim(h.code::text) = trim(j.hcode::text)
   AND (nullif(trim(h.daibiki::text), '') IS NOT NULL OR h.name LIKE '%代%')
   AND coalesce(j.denku, 0) <> 2
   AND coalesce(j.daibiki, 0) = 0
   AND coalesce(j.total, 0) > 0;

ALTER TABLE trjyuden ENABLE TRIGGER USER;

-- 確認: 会社ごとの、代引金額が入っている伝票と、そのうち合計金額と違うもの
SELECT id, count(*) AS "代引金額あり", count(*) FILTER (WHERE daibiki <> total) AS "合計金額と違う"
  FROM trjyuden WHERE daibiki > 0 GROUP BY id ORDER BY id;
COMMIT;
