-- =====================================================================
-- 代引の受注伝票の代引金額（trjyuden.daibiki）に合計金額を入れる: Hasura の SQL 画面用（2026-12-19）
--
-- 20261219_daibiki.sql と同じ内容を、受注日の新しい伝票から 1 万件ずつ行う
-- （全部で約 20 万件あり、Hasura の SQL 画面の制限時間 10 秒では一度に終わらないため）。
--   ・1 回目で直近 1 年あまりの伝票に入る。結果の「残り」が 0 になるまで、同じ SQL をくり返し流す
--   ・制限時間のエラーになったときは、LIMIT 10000 を小さくする（エラーの回の変更は残らない）
--   ・マーシャル（id 1）だけ（東海堂 id 2 は不要）
--   ・public に流すときは、下の search_path を public に変える
--   ・Hasura が全体を 1 つのトランザクションで流すので、BEGIN / COMMIT は書かない
-- =====================================================================
SET LOCAL search_path TO test;
ALTER TABLE trjyuden DISABLE TRIGGER USER;

WITH t AS (
  SELECT j.id, j.denno
    FROM trjyuden j
    JOIN mshokuri h ON h.id = j.id AND trim(h.code::text) = trim(j.hcode::text)
   WHERE j.id = 1
     AND (nullif(trim(h.daibiki::text), '') IS NOT NULL OR h.name LIKE '%代%')
     AND coalesce(j.denku, 0) <> 2
     AND coalesce(j.daibiki, 0) = 0
     AND coalesce(j.total, 0) > 0
   ORDER BY j.day DESC NULLS LAST, j.denno DESC
   LIMIT 10000
)
UPDATE trjyuden j
   SET daibiki = j.total, daibzei = coalesce(j.taxtotal, 0)
  FROM t
 WHERE j.id = t.id AND j.denno = t.denno;

ALTER TABLE trjyuden ENABLE TRIGGER USER;

-- 結果: 残りの件数と、まだ入っていない伝票の一番新しい受注日
SELECT current_schema() AS schema, count(*) AS "残り", max(j.day) AS "残りの一番新しい受注日"
  FROM trjyuden j
  JOIN mshokuri h ON h.id = j.id AND trim(h.code::text) = trim(j.hcode::text)
 WHERE j.id = 1
   AND (nullif(trim(h.daibiki::text), '') IS NOT NULL OR h.name LIKE '%代%')
   AND coalesce(j.denku, 0) <> 2
   AND coalesce(j.daibiki, 0) = 0
   AND coalesce(j.total, 0) > 0;
