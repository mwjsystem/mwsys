-- 東海堂（現行 ID 32 → 新 ID 2）用。work\移行用SQL\zaiko.sql の ID 32 版  出力: マーシャルと同じく day の範囲を書き換えて 3 回出す。trzaiko1.csv（2000-01-01〜2014-12-31）/ trzaiko2.csv（2015-01-01〜2023-06-30）/ trzaiko3.csv（2023-07-01 以降）
--   倉庫の絞り込みは旧 zaiko2.sql と同じく無し。商品コードは他の表と合わせて大文字にする（旧 zaiko2.sql は trim だけ）
select
    2 "id"
    , Trim(SCODE)
    , Trim(UPPER(GCODE))
    , DAY
    , HATU
    , HNYU
    , NYUK
    , JYUT
    , (SYUK - HENP) SYUK
    , HENP
    , MOVI
    , MOVO
    , HAKI
    , TENI
    , TENO
from
    zaiko 
where
    id = 32
--    and day between '20000101' AND '20141231'
--    and day between '20150101' AND '20230630'
   and day > '20230630' 
   and trim(gcode) is not null
   -- 商品マスタに無い品番は出さない（2026-12-13 に NGB-… の 9 行。数はすべて 0）
   and exists (select 1 from goods g where g.id = zaiko.id and trim(upper(g.code)) = trim(upper(zaiko.gcode)))
   -- ありえない日付（20260694 など。2026-11-29 に ID 1 で見た分は数がすべて 0）は出さない
   and substr(day, 5, 2) between '01' and '12'
   and substr(day, 7, 2) between '01' and '31'
   and not (substr(day, 5, 2) in ('04', '06', '09', '11') and substr(day, 7, 2) = '31')
   and not (substr(day, 5, 2) = '02' and substr(day, 7, 2) > '29')

