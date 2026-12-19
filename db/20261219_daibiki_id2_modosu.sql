\encoding UTF8
-- =====================================================================
-- 東海堂（id 2）の受注伝票に入れた代引金額を 0 に戻す（2026-12-19）
--
-- 20261219_daibiki.sql の最初の版は id 2 にも合計金額を入れた（test の 13,263 件）。id 2 は不要なので戻す。
--   ・test だけで流す（public には流していない）。psql で流す
--   ・代引金額が合計金額と同じ伝票だけを戻す。件数が 13,263 件でないときは、何も変えずに止まる
-- =====================================================================
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path TO test;
SET LOCAL statement_timeout = 0;
-- 操作ログを残さない・更新日時を変えない
ALTER TABLE trjyuden DISABLE TRIGGER USER;

DO $$
DECLARE n integer;
BEGIN
  UPDATE trjyuden SET daibiki = 0, daibzei = 0
   WHERE id = 2 AND daibiki > 0 AND daibiki = total;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 13263 THEN
    RAISE EXCEPTION 'id 2: % rows (expected 13263). Nothing was changed.', n;
  END IF;
END $$;

ALTER TABLE trjyuden ENABLE TRIGGER USER;

-- 確認: id 2 の行が出なければよい
SELECT current_schema() AS schema, id, count(*) AS daibiki_ari
  FROM trjyuden WHERE daibiki > 0 GROUP BY id ORDER BY id;
COMMIT;
