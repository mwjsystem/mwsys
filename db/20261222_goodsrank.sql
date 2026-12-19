-- =====================================================================
-- 商品別順位表（現行の通販Pro の「商品別順位表」の置き換え。画面は /repgrank。kaizen その他 61・堀さん）
--
--   fgoodsrank : 期間内の受注の明細を、商品ごとに合計する（順位・構成率は画面で付ける）
--     p_kind  日付の種類: 'day' 受付日 / 'uday' 売上日 / 'sday' 出荷日
--     p_tori  取引区分: '' 全体 / '0' 都度請求 / '1' 月締め請求
--     p_dai   伝票の大分類（'' は全体）
--     p_chu   伝票の部門 = 中分類（'' は全体）
--   ・数は明細の数量、額は明細の金額（money。外税の伝票は税抜、内税の伝票は税込のまま。現行と同じ）
--   ・返品（denku = 2）は、売上と分けて rsuu・rmoney に入れる（プラスの数）
--   ・商品区分・カテゴリなどは、今の商品マスタの値
--   2025/1/1〜12/31（受付日）の現行の順位表と、上位 22 商品の数・額・構成率が合うことを確かめた式
--
-- 適用方法: Hasura コンソール > Data > SQL で、search_path を test / public に切り替えて 1 回ずつ実行する。何度実行してもよい
-- インデックス（受付日の集計を速くする）は時間がかかるので、20261222_goodsrank_index.sql に分けた。無くても集計はできる
-- 先に 20261221_msgoods_dantai.sql（団体組織）を流しておくこと
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

-- 関数の戻り値の型（Hasura の関数は、Track した表の行を返す必要がある。行は入らない）
CREATE TABLE IF NOT EXISTS tgoodsrank (
    gcode    text
  , gtext    text
  , gkbn     text     -- 商品区分（0 通常 / 1 送料 / 2 手数料 / 3 値引）
  , category text
  , subcat   text
  , dantai   text     -- 団体組織
  , tcode    text     -- 商品の管理担当者
  , suu      numeric  -- 売上数
  , rsuu     numeric  -- 返品数
  , money    numeric  -- 売上額
  , rmoney   numeric  -- 返品額
);

CREATE OR REPLACE FUNCTION fgoodsrank(p_id smallint, p_kind text, p_from date, p_to date, p_tori text, p_dai text, p_chu text)
RETURNS SETOF tgoodsrank AS $$
  WITH d0 AS (
    SELECT j.denno, j.denku, j.torikbn, j.daibunrui, j.chubunrui FROM trjyuden j
     WHERE p_kind = 'day' AND j.id = p_id AND j.day BETWEEN p_from AND p_to AND j.del IS NOT TRUE
    UNION ALL
    SELECT j.denno, j.denku, j.torikbn, j.daibunrui, j.chubunrui FROM trjyuden j
     WHERE p_kind = 'uday' AND j.id = p_id AND j.uday BETWEEN p_from AND p_to AND j.del IS NOT TRUE
    UNION ALL
    SELECT j.denno, j.denku, j.torikbn, j.daibunrui, j.chubunrui FROM trjyuden j
     WHERE p_kind = 'sday' AND j.id = p_id AND j.sday BETWEEN p_from AND p_to AND j.del IS NOT TRUE
  ), d AS (
    SELECT d0.denno, coalesce(d0.denku = 2, false) AS ret
      FROM d0
     WHERE (p_tori = '' OR coalesce(d0.torikbn, false) = (p_tori = '1'))
       AND (p_dai = '' OR trim(d0.daibunrui::text) = p_dai)
       AND (p_chu = '' OR trim(d0.chubunrui::text) = p_chu)
  ), s AS (
    SELECT t.gcode, max(t.gtext) AS gtext,
           coalesce(sum(t.suu) FILTER (WHERE NOT d.ret), 0) AS suu, coalesce(sum(t.suu) FILTER (WHERE d.ret), 0) AS rsuu,
           coalesce(sum(t.money) FILTER (WHERE NOT d.ret), 0) AS money, coalesce(sum(t.money) FILTER (WHERE d.ret), 0) AS rmoney
      FROM d
      JOIN trjyumei t ON t.id = p_id AND t.denno = d.denno
     WHERE t.del IS NOT TRUE AND trim(t.gcode) <> ''
     GROUP BY t.gcode
  )
  SELECT s.gcode::text, coalesce(g.gtext, s.gtext)::text, coalesce(nullif(trim(r.gkbn::text), ''), '0'),
         trim(r.category::text), trim(r.subcat::text), trim(g.dantai::text), trim(r.tcode::text),
         s.suu::numeric, s.rsuu::numeric, s.money::numeric, s.rmoney::numeric
    FROM s
    LEFT JOIN msgoods g ON g.id = p_id AND g.gcode = s.gcode
    LEFT JOIN msggroup r ON r.id = g.id AND r.code = g.code
$$ LANGUAGE sql STABLE
SET search_path FROM CURRENT;

-- ---------------------------------------------------------------------
-- Hasura 側の設定（test・public とも）
--   1. Reload metadata
--   2. 表 tgoodsrank を Track し、staff に select 権限（Without any checks・すべての列）を付ける
--   3. 関数 fgoodsrank を Track する（Data > スキーマ > Untracked custom functions）
-- 確認用（現行の 2025 年の見本は M-FEE 36 / 18,349,089、WALLMAT 539・返品 5 / 8,561,900・81,000。合計 891,715,784）:
--   SELECT gcode, suu, rsuu, money, rmoney FROM test.fgoodsrank(1::smallint, 'day', date '2025-01-01', date '2025-12-31', '', '', '') WHERE gkbn = '0' ORDER BY money - rmoney DESC LIMIT 10;
--   SELECT sum(money - rmoney) FROM test.fgoodsrank(1::smallint, 'day', date '2025-01-01', date '2025-12-31', '', '', '') WHERE gkbn = '0';
-- ---------------------------------------------------------------------
