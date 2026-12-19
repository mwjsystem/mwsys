-- 団体組織の名前（マーシャル・ID 1。FREECD の区分 202 = 商品フリーコード２）  出力: dantai_name.csv（ヘッダ付き）
--   ../dantai_load.sql で msbunrui（kubun = dantai）に入れる
select
    trim(f.code)                           "value"
    , f.name                               "viewval"
from
    freecd f
where
    f.id = 1
    and f.kubun = 202
    and trim(f.code) is not null
order by
    1
