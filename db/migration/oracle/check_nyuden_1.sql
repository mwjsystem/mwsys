-- マーシャル（現行 ID 1）の入金伝票を出す前の確認（読むだけ）。区分ごとに 1 行
--   件数・見出しの数は、出した CSV の行数（trnyuden.csv・trnyusub.csv）と同じになるはず（kubun が 0・1 の合計）
--   「なし」「日付」の列が 0 でなければ、その行は新システムに入らない（空にできない列・ありえない日付）ので、先に直し方を決める
select
    x.kubun "kubun"
    , count(*) "meisai"
    , count(distinct x.denno || '_' || x.day) "midashi"
    , min(x.day) "min_day"
    , max(x.day) "max_day"
    , sum(nvl(x.nmoney, 0)) "nmoney"
    , sum(nvl(x.smoney, 0)) "smoney"
    , sum(nvl(x.tmoney, 0)) "tmoney"
    , sum(case when trim(x.mcode) is null then 1 else 0 end) "mcode_nasi"
    , sum(case when trim(x.tcode) is null then 1 else 0 end) "tcode_nasi"
    , sum(case when trim(x.code) is null then 1 else 0 end) "code_nasi"
    , sum(case when trim(x.pcode) is null then 1 else 0 end) "pcode_nasi"
    , sum(case when nvl(x.day, 0) <= 0 then 1 else 0 end) "day_nasi"
    , sum(case
        when nvl(x.day, 0) <= 0 then 0
        when x.day < 19000101 or x.day > 20991231 then 1
        when mod(trunc(x.day / 100), 100) not between 1 and 12 then 1
        when mod(x.day, 100) < 1 then 1
        when mod(x.day, 100) > to_number(to_char(last_day(to_date(to_char(trunc(x.day / 100)) || '01', 'YYYYMMDD')), 'DD')) then 1
        else 0 end) "day_dame"
from
    nyuden x
where
    x.id = 1
group by
    x.kubun
order by
    x.kubun
