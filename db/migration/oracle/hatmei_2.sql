-- 東海堂（現行 ID 32 → 新 ID 2）用。work\移行用SQL\hatmei.sql の ID 32 版（2026-11-27）
select
    2 "id"
    , m.denno
    , m.line
    , m.day
    , DECODE(m.inday, 0, '', m.inday)
    , trim(upper(m.gcode)) GCODE
    , g.name
    , m.suu
    , m.tanka
    , m.money
    , nvl(m.taxrate, '')
    , nvl(m.mbikou, ' ')
    , ' '
    , cast('' as varchar2(1))
    , DECODE(m.inday, 0, '', m.inday)
    , cast('' as varchar2(1))
    , indaykbn
    , taxflg 
from
    hatumei m 
    inner join goods g 
        on m.id = g.id 
        and m.gcode = g.code 
where
    m.id = 32


