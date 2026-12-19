-- 商品の団体組織（マーシャル・ID 1。GOODS.FCODE2）  出力: dantai_goods.csv（ヘッダ付き）
--   ../dantai_load.sql で msgoods.dantai に入れる
select
    trim(upper(g.code))                    "gcode"
    , trim(g.fcode2)                       "dantai"
from
    goods g
where
    g.id = 1
    and trim(g.code) is not null
    and trim(g.fcode2) is not null
order by
    1
