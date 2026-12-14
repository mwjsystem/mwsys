-- 東海堂（現行 ID 32 → 新 ID 2）用。入金伝票の見出し（区分・伝票番号・入金日ごとに 1 行。金額は明細の合計）  出力: trnyusub.csv
--   マーシャル（work\移行用SQL\入金伝票.xlsm）の出力と同じ形（2026-12-13 に 15,261 件で、合計・受注伝票番号の決まりが同じことを確認）
--   顧客・担当・請求先・メモは、その日の最初の行のもの。nyuden_2.sql と条件を合わせておくこと
select
    2 "id"
    , n.kubun "kubun"
    , n.denno "denno"
    , n.day "day"
    , max(trim(n.mcode)) keep (dense_rank first order by n.eda, n.line) "mcode"
    , max(trim(n.tcode)) keep (dense_rank first order by n.eda, n.line) "tcode"
    , max(trim(n.code)) keep (dense_rank first order by n.eda, n.line) "code"
    , max(n.memo) keep (dense_rank first order by n.eda, n.line) "memo"
    , to_char(sysdate, 'YYYY-MM-DD HH24:MI:SS') "cre"
    , '10' "cre_by"
    , to_char(sysdate, 'YYYY-MM-DD HH24:MI:SS') "upd"
    , '10' "upd_by"
    , case when n.kubun = 0 then n.denno end "jdenno"
    , cast('' as varchar2(1)) "idenno"
    , sum(nvl(n.nmoney, 0)) "nmoney"
    , sum(nvl(n.smoney, 0)) "smoney"
    , sum(nvl(n.tmoney, 0)) "tmoney"
from
    nyuden n
where
    n.id = 32
    and n.kubun in (0, 1)
    and n.day > 0
group by
    n.kubun
    , n.denno
    , n.day
order by
    n.kubun
    , n.denno
    , n.day
