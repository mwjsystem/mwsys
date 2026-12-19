-- =====================================================================
-- 請求書の送付の進捗から「経理確認済」を無くす（2026-12-19 ユーザー決定。20261028_seikyu_status.sql の適用後に実行する）
--
--   trseikyu.sstatus: 0 未確認 → 2 営業確認依頼済 → 3 営業OK → 4 顧客送付済
--     ・1（経理確認済）は使わない。ほかの値は変えない（送付済のデータを書き換えないため）
--     ・今 1 の請求伝票は 0（未確認）に戻す。取消済の請求伝票はそのまま
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する（すぐ終わる）。
--           何度流してもよい。プログラムを反映する前に実行する。Hasura の権限は変えなくてよい。
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

BEGIN;

-- 操作ログには残さない（人が進捗を変えたのではないため）
ALTER TABLE trseikyu DISABLE TRIGGER trseikyu_opelog;
UPDATE trseikyu SET sstatus = 0 WHERE sstatus = 1 AND NOT del;
ALTER TABLE trseikyu ENABLE TRIGGER trseikyu_opelog;

-- 進捗は 0 → 2 → 3 → 4 を 1 段階ずつ。取消済の請求伝票の進捗は変えられない。顧客送付済の請求伝票は取り消せない
CREATE OR REPLACE FUNCTION trseikyu_check_status() RETURNS trigger AS $$
DECLARE
  steps smallint[] := ARRAY[0, 2, 3, 4];
BEGIN
  IF NEW.sstatus IS DISTINCT FROM OLD.sstatus THEN
    IF OLD.del THEN
      RAISE EXCEPTION '請求伝票%は取消済のため進捗を変更できません', OLD.denno;
    END IF;
    IF coalesce(abs(array_position(steps, NEW.sstatus) - array_position(steps, OLD.sstatus)), 0) <> 1 THEN
      RAISE EXCEPTION '請求伝票%の進捗は 1 段階ずつしか変更できません（% → %）', OLD.denno, OLD.sstatus, NEW.sstatus;
    END IF;
  END IF;
  IF NEW.del AND NOT OLD.del AND OLD.sstatus >= 4 THEN
    RAISE EXCEPTION '請求伝票%は顧客へ送付済のため取り消せません（進捗を戻してから取り消してください）', OLD.denno;
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

COMMENT ON COLUMN trseikyu.sstatus IS '送付の進捗: 0 未確認 / 2 営業確認依頼済 / 3 営業OK / 4 顧客送付済（1 は使わない。旧 経理確認済）';

COMMIT;

-- 確認: 進捗 1 の行（取消済を除く）が無いこと
SELECT sstatus AS 進捗, count(*) AS 件数 FROM trseikyu WHERE NOT del GROUP BY sstatus ORDER BY sstatus;
