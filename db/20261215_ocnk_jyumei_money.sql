-- =====================================================================
-- おちゃのこ受注取込で作った受注明細の金額を埋める（何度実行してもよい）
--   取込（frmocnk）は明細に money（単価×数量）だけを入れ、税抜金額(toutmoney)・税込金額(tinmoney)・
--   消費税(taxmoney)・税率(taxrate)・原価(genka/tgenka) を入れていなかった。
--   受注伝票画面は在庫品の行だけ開いたときに計算し直すので、送料（Z01）などの行は税込金額が空で、
--   送料計・税込合計にも入らなかった（例: 伝票 3700008）。売上・請求の集計も明細の金額を使うため、データを直す。
--   対象: 受注方法 9（WEB）の伝票で、明細の toutmoney / tinmoney / taxmoney のどれかが NULL の行。
--   計算は受注伝票画面（calcMei）と同じ:
--     外税(0): 消費税 = round(単価 × 税率/100) × 数量、税抜 = 金額、税込 = 金額 + 消費税
--     内税(1): 消費税 = 金額 × 税率 ÷ (100 + 税率) の切り上げ、税抜 = 金額 - 消費税、税込 = 金額
--     非課税(2): 消費税 = 0、税抜 = 税込 = 金額
--   税区分が空の行は内税とみなす（おちゃのこの金額は税込）。税率が空の行は単価マスタの最新の税率（無ければ 10）。
--   伝票ヘッダの合計（gtotalzn・soryozn・taxtotal・total など）は取込時におちゃのこの金額から入れてあるので変えない。
--   スキーマ（test / 本番）は実行する環境に合わせて search_path を設定してから実行する。
-- =====================================================================

-- 1. 確認（直す前に件数と内容を見る）
WITH tk AS (
  SELECT DISTINCT ON (t.id, t.gcode) t.id, t.gcode, t.taxrate, t.genka
    FROM msgtanka t
   ORDER BY t.id, t.gcode, t.day DESC
)
SELECT m.denno, m.line, m.gcode, m.suu, m.tanka, m.money, m.mtax, m.taxrate, tk.taxrate AS mst_taxrate,
       m.toutmoney, m.tinmoney, m.taxmoney
  FROM trjyumei m
  JOIN trjyuden j ON j.id = m.id AND j.denno = m.denno
  LEFT JOIN tk ON tk.id = m.id AND tk.gcode = m.gcode
 WHERE j.jcode = '9'
   AND (m.toutmoney IS NULL OR m.tinmoney IS NULL OR m.taxmoney IS NULL)
 ORDER BY m.denno, m.line;

-- 2. 修正
BEGIN;

WITH tk AS (
  SELECT DISTINCT ON (t.id, t.gcode) t.id, t.gcode, t.taxrate, t.genka
    FROM msgtanka t
   ORDER BY t.id, t.gcode, t.day DESC
), src AS (
  SELECT m.id, m.denno, m.line,
         coalesce(m.tanka, 0)::numeric AS tanka,
         coalesce(m.suu, 0)::numeric AS suu,
         coalesce(m.money, coalesce(m.tanka, 0) * coalesce(m.suu, 0))::numeric AS money,
         coalesce(nullif(trim(m.mtax::text), ''), '1') AS mtax,
         coalesce(nullif(trim(m.taxrate::text), '')::numeric, nullif(trim(tk.taxrate::text), '')::numeric, 10) AS rate,
         coalesce(m.genka, tk.genka, 0)::numeric AS genka
    FROM trjyumei m
    JOIN trjyuden j ON j.id = m.id AND j.denno = m.denno
    LEFT JOIN tk ON tk.id = m.id AND tk.gcode = m.gcode
   WHERE j.jcode = '9'
     AND (m.toutmoney IS NULL OR m.tinmoney IS NULL OR m.taxmoney IS NULL)
), calc AS (
  SELECT s.*,
         CASE s.mtax
           WHEN '0' THEN round(s.tanka * s.rate / 100) * s.suu
           WHEN '2' THEN 0
           ELSE sign(s.money) * ceil(round(abs(s.money)) * s.rate / (100 + s.rate))
         END AS tax
    FROM src s
)
UPDATE trjyumei m
   SET mtax      = c.mtax,
       taxrate   = coalesce(m.taxrate, (SELECT tk.taxrate FROM tk WHERE tk.id = m.id AND tk.gcode = m.gcode), '10'),
       money     = c.money,
       taxmoney  = c.tax,
       toutmoney = CASE WHEN c.mtax IN ('0', '2') THEN c.money ELSE c.money - c.tax END,
       tinmoney  = CASE WHEN c.mtax = '0' THEN c.money + c.tax ELSE c.money END,
       genka     = coalesce(m.genka, c.genka),
       tgenka    = coalesce(m.tgenka, round(c.genka * c.suu))
  FROM calc c
 WHERE m.id = c.id AND m.denno = c.denno AND m.line = c.line;

-- 確認: 3700008 の Z01 が 税抜 1,500・消費税 150・税込 1,650 になっていること
SELECT denno, line, gcode, money, mtax, taxrate, toutmoney, taxmoney, tinmoney, tgenka
  FROM trjyumei WHERE denno = 3700008 ORDER BY line;

COMMIT;  -- 結果がおかしければ COMMIT の代わりに ROLLBACK;
