-- マーシャル（現行 ID 1 → 新 ID 1）用。work\移行用SQL\zaiko.sql の写し（元から ID 1 だけ）  出力: 下の day の範囲を書き換えて 3 回出す。trzaiko1.csv（2000-01-01〜2014-12-31）/ trzaiko2.csv（2015-01-01〜2023-06-30）/ trzaiko3.csv（2023-07-01 以降）
select
    ID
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
    id = 1 
    and scode in ( 
        '    01'
        , '   001'
        , '   002'
        , '   009'
        , '   011'
        , '   013'
        , '   014'
        , '   015'
        , '   016'
        , '   017'
        , '   019'
        , '   021'
        , '   023'
        , '   032'
        , '   033'
        , '   035'
        , '   036'
        , '   037'
        , '   038'
        , '   039'
        , '   101'
        , '   102'
        , '   501'
        , '   502'
        , '   503'
        , '   504'
        , '   505'
        , '   506'
        , '   507'
        , '   508'
        , '   509'
        , '   510'
        , '   511'
        , '   666'
        , '   703'
        , '   997'
    )
--    and day between '20000101' AND '20141231'
--    and day between '20150101' AND '20230630'
   and day > '20230630' 
   and trim(gcode) is not null
   -- ありえない日付（20260694 など。2026-11-29 に見た分は数がすべて 0）は出さない
   and substr(day, 5, 2) between '01' and '12'
   and substr(day, 7, 2) between '01' and '31'
   and not (substr(day, 5, 2) in ('04', '06', '09', '11') and substr(day, 7, 2) = '31')
   and not (substr(day, 5, 2) = '02' and substr(day, 7, 2) > '29')

