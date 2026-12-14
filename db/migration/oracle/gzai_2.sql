-- 東海堂（現行 ID 32 → 新 ID 2）用。work\移行用SQL\gzai.sql の ID 32 版（2026-11-27）
select
    2 "id"
    , trim(UPPER(code)) "gcode"
    , trim(UPPER(zcode)) "zcode"
    , irisuu "irisu" 
from
    gzai 
where
    id = 32
    -- 商品マスタに無い品番の構成品は出さない（2026-12-13 に 67 件。TU3-… など）
    and exists (select 1 from goods g where g.id = gzai.id and g.code = gzai.code)
    and exists (select 1 from goods g where g.id = gzai.id and g.code = gzai.zcode)


