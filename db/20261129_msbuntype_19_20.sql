\encoding UTF8
-- =====================================================================
-- 帳票タイプマスタ（msbuntype）に、現行の文章マスターにある 19・20 を足す（マーシャル id 1）
--   19 納品書と同梱無請求書 … 請求書（同梱しない）＋ 納品書（同梱）  ← 現行で使っている顧客が 5 件
--   20 納品書と同梱無領収書 … 領収書（同梱しない）＋ 納品書（同梱）
-- 値は今ある行に合わせた（2026-11-29 リハーサルで確認）
--   first / second … 帳票（20 納品書・30 請求書・40 領収書 …、無しは NO）
--   saki / sksec   … shuk 同梱する・hkan 同梱しない（07・17 の「同梱無」と同じ）・hkae、無しは NNNO
--   近い行: 06 請求書と納品書 = 30 shuk 20 shuk、18 領収書と納品書 = 40 shuk 20 shuk
-- 22 (再発行)領収書 は、再発行の帳票が新システムに無いので足さない
--
-- 帳票タイプマスタはデータ移行で写さない（06_copy_to_public.sql の対象外）ので、public と test の両方に入れる。
-- 何度流してもよい（あれば名前と帳票を上書きする）。画面（各マスタ → 帳票タイプマスタ）で直してもよい。
-- 2026-11-29: 1 回目は \encoding が無く、名前が文字化けして入った。流し直すと直る
-- =====================================================================
\set ON_ERROR_STOP on
BEGIN;

UPDATE public.msbuntype SET name = '納品書と同梱無請求書', first = '30', saki = 'hkan', second = '20', sksec = 'shuk' WHERE id = 1 AND code = '19';
UPDATE public.msbuntype SET name = '納品書と同梱無領収書', first = '40', saki = 'hkan', second = '20', sksec = 'shuk' WHERE id = 1 AND code = '20';
UPDATE test.msbuntype   SET name = '納品書と同梱無請求書', first = '30', saki = 'hkan', second = '20', sksec = 'shuk' WHERE id = 1 AND code = '19';
UPDATE test.msbuntype   SET name = '納品書と同梱無領収書', first = '40', saki = 'hkan', second = '20', sksec = 'shuk' WHERE id = 1 AND code = '20';

INSERT INTO public.msbuntype (id, code, name, first, saki, second, sksec) VALUES
  (1, '19', '納品書と同梱無請求書', '30', 'hkan', '20', 'shuk'),
  (1, '20', '納品書と同梱無領収書', '40', 'hkan', '20', 'shuk')
ON CONFLICT DO NOTHING;

INSERT INTO test.msbuntype (id, code, name, first, saki, second, sksec) VALUES
  (1, '19', '納品書と同梱無請求書', '30', 'hkan', '20', 'shuk'),
  (1, '20', '納品書と同梱無領収書', '40', 'hkan', '20', 'shuk')
ON CONFLICT DO NOTHING;

SELECT 'public' AS schema, code, name, first, saki, second, sksec FROM public.msbuntype WHERE id = 1 AND code IN ('06', '18', '19', '20')
UNION ALL
SELECT 'test', code, name, first, saki, second, sksec FROM test.msbuntype WHERE id = 1 AND code IN ('06', '18', '19', '20')
ORDER BY 1, 2;

COMMIT;
