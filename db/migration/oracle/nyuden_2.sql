-- 東海堂（現行 ID 32 → 新 ID 2）用。入金伝票の明細  出力: trnyuden.csv
--   マーシャル（work\移行用SQL\入金伝票.xlsm）の出力と同じ形。kubun 0 = 都度（denno は受注伝票番号）/ 1 = 掛（denno は入金伝票番号）
--   同じ入金日に枝番 eda が複数あっても重ならないように、行番号は入金日ごとに振り直す（枝番が 1 つなら現行の行番号の順のまま）
select
    2 "id"
    , n.kubun "kubun"
    , n.denno "denno"
    , n.day "day"
    , row_number() over (partition by n.kubun, n.denno, n.day order by n.eda, n.line) "line"
    , n.pcode "pcode"
    , nvl(n.nmoney, 0) "nmoney"
    , nvl(n.smoney, 0) "smoney"
    , nvl(n.tmoney, 0) "tmoney"
    , cast('' as varchar2(1)) "mbiko"
from
    nyuden n
where
    n.id = 32
    and n.kubun in (0, 1)
    and n.day > 0
order by
    n.kubun
    , n.denno
    , n.day
    , 5
