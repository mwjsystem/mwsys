-- 東海堂（現行 ID 32）のマスタの抽出 SQL を作るための下調べ 2（読むだけ）。現行（Oracle）で流して、結果を Excel で渡してください
-- コードと名前の一覧。ID 1（マーシャル）も出すのは、新システムの ID 1 のマスタと見比べて、区分の対応を確かめるため
-- 住所・電話・口座番号は出さない
select 'BUNRUI' tbl, id, to_char(kubun) kubun, to_char(code) code, name
     , 'jyun=' || jyun || ' syurui=' || syurui || ' web=' || web etc
  from bunrui where id in (1, 32)
union all
select 'FREENM', id, to_char(kubun), null, name, null
  from freenm where id in (1, 32)
union all
select 'FREECD', id, to_char(kubun), trim(code), name, null
  from freecd where id in (1, 32)
union all
select 'STAFF', id, null, trim(code), name, 'kana=' || kana || ' bun=' || bun
  from staff where id in (1, 32)
union all
select 'SOUKO', id, null, trim(code), name, 'subname=' || subname || ' bun=' || bun
  from souko where id in (1, 32)
union all
select 'OKURI', id, to_char(kubun), to_char(code), name, 'subname=' || subname || ' jyun=' || jyun || ' hcode=' || hcode
  from okuri where id in (1, 32)
union all
select 'OKURIINIT', id, null, to_char(okuri), trim(souko), 'start=' || startno || ' end=' || endno || ' last=' || lastno
  from okuriinit where id in (1, 32)
union all
select 'SAGAWAINIT', id, null, trim(code), name, 'hcode=' || hcode || ' start=' || startno || ' end=' || endno || ' last=' || lastno
  from sagawainit where id in (1, 32)
union all
select 'SAGAWAOKURI', id, trim(scode), to_char(ocode), null, 'cool=' || coolkbn || ' binsyu=' || binsyu || ' hkt=' || hkt
  from sagawaokuri where id in (1, 32)
union all
select 'SAGAWAHKT', id, trim(scode), to_char(hkcode), null, 'hkt=' || hkt
  from sagawahkt where id in (1, 32)
union all
select 'HOLIDAY', id, null, trim(souko), null, 'count=' || count(*) || ' from=' || min(holiday) || ' to=' || max(holiday)
  from holiday where id in (1, 32) group by id, trim(souko)
order by 1, 2, 3, 4
