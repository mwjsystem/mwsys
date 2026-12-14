-- 東海堂（現行 ID 32）のマスタの抽出 SQL を作るための下調べ（読むだけ）。現行（Oracle）で流して、結果を Excel で渡してください
-- ID 列のある表の、列の一覧（1 行 = 1 列）。表の定義だけを読むので軽い（データの件数は数えない）
select
    c.owner
    , c.table_name
    , c.column_id
    , c.column_name
    , c.data_type
    , c.data_length
from
    all_tab_columns c
where
    c.owner not in ('SYS', 'SYSTEM', 'XDB', 'MDSYS', 'CTXSYS', 'WMSYS', 'OLAPSYS', 'ORDSYS', 'ORDDATA', 'EXFSYS', 'DBSNMP', 'SYSMAN', 'OUTLN')
    and exists (
        select 1 from all_tab_columns i
         where i.owner = c.owner and i.table_name = c.table_name and i.column_name = 'ID'
    )
order by
    c.owner
    , c.table_name
    , c.column_id
