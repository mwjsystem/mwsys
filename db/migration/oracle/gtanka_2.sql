-- 東海堂（現行 ID 32 → 新 ID 2）用。work\移行用SQL\gtanka.sql の ID 32 版（2026-11-27）  出力: msgtanka.csv
--   04_goods.sql で差分更新するため、ヘッダの列名は新システム msgtanka の列名にしている（列名で当てる）
--   ID 32 は tanka9 をそのまま tanka9 に、営業原価 cost は 0（旧 gtanka.sql と同じ。ID 1 とは逆）
--   通貨: すべて JPY。旧 gtanka.sql は goods.sbun = '2' を USD にしていたが、原価 genka は sbun = '2' の商品も円で入っている
--         （2026-12-13 の CSV で確認。例 WKF赤帯 上代 3,000・原価 397）。USD のままだと原価がレート倍になる
select
    2                                      "id"
    , trim(upper(t.code))                  "gcode"
    , decode(t.day, 0, '20000101', t.day)  "day"
    , t.tanka1                             "tanka1"
    , t.tanka2                             "tanka2"
    , t.tanka3                             "tanka3"
    , t.tanka4                             "tanka4"
    , t.tanka5                             "tanka5"
    , t.tanka6                             "tanka6"
    , t.tanka7                             "tanka7"
    , t.tanka8                             "tanka8"
    , t.tanka9                             "tanka9"
    , 0                                    "cost"
    , t.genka                              "genka"
    , t.taxrate                            "taxrate"
    , 'JPY'                                "currency"
from
    gtanka t
    inner join goods g on g.id = t.id and g.code = t.code
where
    t.id = 32
