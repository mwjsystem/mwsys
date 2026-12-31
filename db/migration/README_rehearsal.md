# データ移行リハーサル手順書（マーシャル：現行 ID 1 → 新 ID 1）

2026-11-27 作成。リハーサルは今回ともう 1 回。問題が無ければ本番移行 → 本稼働。
東海堂（現行 ID 32 → 新 ID 2）は、マーシャルの本稼働が安定してから同じ手順で行う（最後の「東海堂のとき」を参照）。

## 方針

| 区分 | 表 | やり方 |
|---|---|---|
| 伝票 | 受注・発注・仕入・移動・展開・在庫調整・発注外入荷・在庫・棚卸・請求・入金 | 会社の行を消して（`00_clear.sql`）CSV を投入 |
| 仕入先 | msvendor | 同上（消して投入） |
| 顧客 | msmember・msmadr | **洗い替え**（`03_member.sql`）。現行に無い項目は最新の受注伝票から補完 |
| 商品 | msgoods・msgtanka・msgzai | **差分更新**（`04_goods.sql`）。CSV の列だけ上書き、無い商品は追加、新システムだけの列は残す |
| システム的なマスタ | 分類・担当者・倉庫・帳票・納品書タイプなど | 今のまま（触らない） |

以前の手順（`work\移行用SQL\psql.xlsm`）は表ごとに TRUNCATE していたが、マーシャル本稼働後に東海堂を入れるときに
マーシャルの行まで消えるので、すべて **会社 ID（id 列）で消す・更新する** ようにした。

## 対象の表と抽出 SQL（現行 → CSV）

抽出 SQL は `db/migration/oracle/`（ID 1 版）。CSV は **ヘッダ付き**、ファイル名は下のとおり（`load.ps1` がこの名前で探す）。

| CSV | 新システムの表 | 抽出 SQL | 備考 |
|---|---|---|---|
| msgoods.csv | msgoods（差分） | goods_1.sql | 現行 GOODS（ファイルレイアウト v322【08】）→ gcode・gtext・jan・unit・tanano・zkbn・gskbn・tkbn。グループ code は追加のときだけ 00TMP |
| msgtanka.csv | msgtanka（差分） | gtanka_1.sql | ヘッダ＝列名（別名を付けた） |
| msgzai.csv | msgzai（差分） | gzai_1.sql | 同上 |
| msmember.csv | msmember（洗い替え） | member_1.sql | 旧 member.sql から受注伝票の結合を外し、seikyuu を追加。2026-12-30 に daihyo・tanto を追加（**26 列。前の 24 列の CSV は使えないので出し直す**） |
| msmadr.csv | msmadr（洗い替え） | memadr_1.sql | |
| msvendor.csv | msvendor | vendor_1.sql | |
| trchoden.csv | trchoden（在庫調整） | hakden_1.sql | |
| trgtana1.csv | trgtana | tana_1.sql | |
| trhatden.csv / trhatmei.csv | trhatden / trhatmei | hatden_1.sql / hatmei_1.sql | |
| trhgnden.csv | trhgnden（発注外入荷） | inzai_1.sql | |
| trjyuden.csv | trjyuden | jyuden_1.sql | 返品は +20000000（一部 +30000000） |
| trjyumei1.csv / trjyumei2.csv | trjyumei | jyumei_1.sql | denno の範囲を分けて 2 回出す（3200000 未満 / 以上。trjyumei3 は使わない） |
| trsiiden.csv / trsiimei.csv | trsiiden / trsiimei | siiden_1.sql / siimei_1.sql | |
| trmovsub.csv / trmovden.csv | trmovsub / trmovden | movsub_1.sql / movden_1.sql | movden は旧 SQL の and/or の優先順位の誤りを直した |
| trtenden.csv | trtenden | tenden_1.sql | |
| trzaiko1.csv / trzaiko2.csv / trzaiko3.csv | trzaiko | zaiko_1.sql | 日付で 3 回出す（1: 2000-01-01〜2014-12-31、2: 2015-01-01〜2023-06-30、3: 2023-07-01 以降）。受注残は全期間の受注−出荷の合計なので、古い分も要る（2026-11-29 決定） |
| trseikyu.csv | trseikyu（trseikyu_load 経由） | seikyu_1.sql | |
| trnyuden.csv / trnyusub.csv | trnyuden / trnyusub | nyuden_1.sql / nyusub_1.sql | 全期間。先に check_nyuden_1.sql で件数と、入らない行が無いかを見る。`入金伝票.xlsm` は**使わない**（2025 年以降だけ・見出しが無く先頭の行が欠ける・最後の明細が欠ける・実行すると public の採番 ndenno を書き換える。1 回目はこれで出したので、2024 年以前の入金が入っていない） |
| （CSV なし） | trjyumzai（受注明細の構成品） | 05_finish.sql で作る | 現行に無い。投入した受注明細と msgzai から（旧 trjyumzai.sql と同じ条件） |
| （CSV なし） | trjyumzai 以外の新システムだけの伝票 | 00_clear.sql で消す | 出荷キープ・未収・加工指示・棚卸入力・仕入チェック・受注履歴（テスト期間の入力） |

### 品目マスタ（goods_1.sql → 04_goods.sql）

- 突き合わせは id・品番（gcode）。CSV にある列（上の 8 列）だけを、値が違えば上書きする。無い品番は追加する。
- サイズ・色・重量・送料区分・個口・発注ロット・海外発注品番・加工前品番・在庫表の列・商品グループは、新システムで入れたものを残す。
- 追加した品番の商品グループは **00TMP（一時仮グループ）**。移行後に新システムでグループを付ける（04 の結果に件数が出る）。
  付け直したグループは、次のリハーサル・本番移行でも戻らない（04 は既存の品番のグループに触らない。
  06 は test が 00TMP のときは public のグループを残す）。test・public のどちらで付け直してもよい。
- 品目グループマスタ（msggroup）は現行に無いので、00〜05 は触らない。リハーサル中は test でグループを作り・付け直し、
  06 で public に写す（主キーで上書き・追加。public にだけあるグループは残す）。
- 中止区分 tkbn: 現行の 1 中止 → 9 廃盤。それ以外は新システムの値のまま（新システムで廃盤・発注専用・在庫管理用にしたものを戻さない）。
- 数量区分 gskbn: 新システムの値のまま（新システムが空のときだけ現行の値）。
- 販売単位 unit（東海堂 comp=2 だけ）: 現行が空なら新システムの値（「個」など）を残す（2026-12-14 決定）。
- 単価・原価・税率（tanka1〜9・cost・genka・taxrate）: 現行が 0 で新システムに値があれば新システムのまま。それ以外は現行で上書き。
- 消費税率 taxrate: 上の突き合わせの後、**8% 以外（空・0 など）はすべて 10%** にする。書き方も 8 / 10 にそろえる（現行は空を 10% とみなしていた。
  2026-12-19 決定。04 が行う）。伝票（受注・発注・仕入）の税率は変えない（受注明細の空は 8 で出す。test の 2014〜2026 年の抜き取りで、8 の明細は 2019 年 9 月以前と食品だけで、10% の伝票に 8 が入ったものは無かった）。
  public にだけある品番は 06 では直らないので、`db/20261224_taxrate.sql` を public にも流しておく。
- 前後の空白・NULL と空文字・10.00 と 10 のような見た目だけの違いは、同じとみなして新システムの値を残す。
  （以上 2026-11-28 リハーサル 1 回目の dry の結果で決めた）
- 現行の kana・subname・分類（dbun・sbun・tbun）・fcode・fmemo・備考・kakuho・konpo などは移さない（必要な列があれば goods_1.sql に足す）。
- 単価（msgtanka）は id・品番・採用日、構成品（msgzai）は id・品番・構成品番で突き合わせる。

## 準備（前日まで）

1. 新システムの DB に、`db/` の SQL がすべて適用済みか確認（test・public）。
2. psql（Windows）に接続できること。接続先は環境変数で渡す（パスワードはスクリプトに書かない）。
   ```powershell
   $env:PGHOST = '<host>'; $env:PGUSER = '<user>'; $env:PGDATABASE = '<db>'
   ```
3. リハーサルは **test スキーマ**（`-Schema test` / `-v schema=test`）に入れる。staging の画面は本番 DB の test を見る設定で確認する。
4. 為替レート: `db/20261209_msrate.sql` を test・public に適用し、`msrate` に会社ごとの USD のレートを適用開始日つきで入れる
   （最初は mssystem.currate が 2000-01-01 の 1 行だけ入る）。02 で受注明細の USD の原価を **受注日のレート** で円にする
   （以前は抽出 SQL で 110 倍の固定）。レートを変えたら 00 からやり直す（02 は換算済みの会社をとばす）

## 当日の手順

所要時間は前回の実績を記入していく（リハーサル 1 回目で計測）。

| # | 作業 | コマンド | 時間 |
|---|---|---|---|
| 1 | 現行の入力を止める（本番のときだけ） | | |
| 2 | 現行から CSV を出す（oracle/*.sql） | `C:\temp\<日付>\` に置く | |
| 3 | 会社の伝票・仕入先を消す | `psql -X -v schema=test -v comp=1 -f 00_clear.sql` | |
| 4 | 受け皿の表を作る・操作ログのトリガーを止める | `psql -X -v schema=test -f 01_before_load.sql` | |
| 5 | CSV を入れる（マスタだけ） | `.\load.ps1 -CsvDir C:\temp\<日付> -Schema test -Comp 1 -Only msgoods,msgtanka,msgzai,msmember,msmadr,msvendor` | |
| 5a | 商品マスタの差分（まず確認 → 更新）。伝票の明細は品番が msgoods にないと入らない（外部キー）ので、伝票より先に | `psql -X -v schema=test -v comp=1 -v dry=1 -f 04_goods.sql` → `psql -X -v schema=test -v comp=1 -f 04_goods.sql` | |
| 5a' | 顧客マスタの洗い替え（1 回目）。受注伝票は顧客が msmember にないと入らない（外部キー）ので、伝票より先に | `psql -X -v schema=test -v comp=1 -f 03_member.sql` | |
| 5b | CSV を入れる（伝票） | `.\load.ps1 -CsvDir C:\temp\<日付> -Schema test -Comp 1 -Only trchoden,trgtana1,trhatden,trhatmei,trhgnden,trjyuden,trjyumei1,trjyumei2,trjyumei3,trsiiden,trsiimei,trmovsub,trmovden,trtenden,trzaiko1,trzaiko2,trzaiko3,trseikyu,trnyuden,trnyusub` | |
| 6 | 請求・入金の付け直し・受注明細の USD 原価を円に・代引の伝票の代引金額に合計金額を入れる | `psql -X -v schema=test -v comp=1 -f 02_after_load.sql` | |
| 7 | 顧客マスタの洗い替え（2 回目。入れた受注伝票から補完） | `psql -X -v schema=test -v comp=1 -f 03_member.sql` | |
| 8・9 | （5a に移した） | | |
| 10 | 採番・受注明細の構成品・件数の確認 | `psql -X -v schema=test -v comp=1 -f 05_finish.sql` | |
| 11 | 顧客マスタの Web会員ID（webid）を入れる（**必ず流す**。下の「Web会員ID」） | Hasura の SQL 画面で `work\20261101_msmember_webid_test.sql`（test 用。public 用は `public_sql_20261029\20261101_msmember_webid_public.sql`） | |
| 12 | test の画面で確認（下の「確認項目」） | | |
| 13 | test の内容を public に写す | `psql -X -v comp=1 -f 06_copy_to_public.sql` | |
| 14 | public の画面で数件確認（件数は 13 の結果で突き合わせ済み） | | |

途中で止まったとき: 3・6・7・9・10・13 はそれぞれ 1 トランザクションなので、直してその番号から流し直せばよい。
5 は 1 ファイルずつなので `-Only trjyumei2` のように失敗したファイルから。ただし同じファイルを 2 回入れると重複するので、
そのときは 3 からやり直す。

## 新 PC（WSL）で流すとき（2026-12-25。リハーサル 2 回目から）

Windows に psql は入れず、WSL から流す。`load.ps1` の代わりに `load.py` を使う（入れ方は同じ）。番号は上の「当日の手順」の表と同じ。
`chcp 65001` や別の PC へのコピーは要らない。エラーが出たらそこで止める（`load.py` と 00・02〜06 は、失敗した分が元に戻る）。

```bash
cd ~/projects/v16/src/db/migration
CSV=/mnt/c/temp/20261226                  # CSV を置いたフォルダ（C:\temp\20261226）
LOG=~/projects/v16/work/20261226移行リハ2; mkdir -p "$LOG"
P="psql -X -P pager=off -v ON_ERROR_STOP=1 -v schema=test"
L="python3 load.py --dir $CSV --schema test --comp 1"

$L --check                                                        # CSV を調べるだけ（名前・列数・会社・文字コード・作成日時）
heroku pg:backups:capture -a mwjtables                            # バックアップ（test と public の両方が入る）

time $P -v comp=1 -f 00_clear.sql       > "$LOG/00.txt"           # 3
time $P -f 01_before_load.sql           > "$LOG/01.txt"           # 4
time $L --only msgoods,msgtanka,msgzai,msmember,msmadr,msvendor   # 5
$P -v comp=1 -v dry=1 -f 04_goods.sql   > "$LOG/04_dry.txt"       # 5a（結果を見てから次へ）
time $P -v comp=1 -f 04_goods.sql       > "$LOG/04.txt"
time $P -v comp=1 -f 03_member.sql      > "$LOG/03_1.txt"         # 5a'
time $L --only trchoden,trgtana1,trhatden,trhatmei,trhgnden,trjyuden,trjyumei1,trjyumei2,trsiiden,trsiimei,trmovsub,trmovden,trtenden,trzaiko1,trzaiko2,trzaiko3,trseikyu,trnyuden,trnyusub   # 5b
time $P -v comp=1 -f 02_after_load.sql  > "$LOG/02.txt"           # 6
time $P -v comp=1 -f 03_member.sql      > "$LOG/03_2.txt"         # 7
time $P -v comp=1 -f 05_finish.sql      > "$LOG/05.txt"           # 10
$P -f ~/projects/v16/work/20261101_msmember_webid_test.sql > "$LOG/webid.txt"   # 11
```

- 投入の前に、Heroku の DB のメンテナンスの予定を見る（`heroku pg:info -a mwjtables`）。2027-01-01 4:30〜8:30（日本時間）は流さない
- 未来の日付の受注: 3624064 は入荷待ちで正しい（2026-12-25 ユーザー確認）。ほかの 4 件（3402624・3623279・3624153・3623474）は現行で直したので、05 の「受注日の範囲」で確かめる

## 顧客マスタの補完（03_member.sql）

現行の顧客マスタに無い項目は、新システムに入れた受注伝票の **受注先（mcode）ごとの最新の 1 件**（取消・返品を除く。受注日 → 伝票番号の新しい順。受注日が未来の伝票は、ほかに伝票が無いときだけ使う）から取る。

| 項目 | 取り方 |
|---|---|
| tcode 内勤担当 / hcode 配送 / jcode 受注方法 / shobunrui 小分類 | 最新の受注伝票の値 |
| pcode 入金予定 | 現行の顧客マスタの値。未設定（空か 0）の顧客だけ、入金予定のある最新の受注伝票の値（2026-12-20 決定） |
| memo マスタ備考 / daihyo 代表者名 / tanto ご担当者 | 現行のフリー項目の 得意先名２（FMEMO1）/ 代表者名（FMEMO2）/ ご担当者（FMEMO3）。前はつないで memo に入れていた |
| ntype 納品書タイプ | 自分宛て（納品先 = 受注先）の最新の受注伝票の帳票タイプ（buntype） |
| tntype 直送納品書タイプ | 別の納品先の最新の受注伝票の帳票タイプ |
| gadr 納品先の初期値 | 最新が直送なら 2、その他住所なら 1、それ以外 0 |
| 受注伝票の無い顧客 | 洗い替え前の新システムの値（控え `mig_msmember_prev`） |
| webid・特別単価区分・mail5・時間帯・領収書宛名・メール対象・JAN | 洗い替え前の新システムの値を戻す |
| Amazon（408223） | 受注取込と同じ値にそろえる（納品書タイプ 10・配送 7・受注方法 10） |

旧 member.sql は納品先（ncode）で最新の受注伝票を取っていたが、受注伝票画面は受注先の顧客マスタから初期値を出すので受注先に変えた。
代表者名・ご担当者を入れるには、**流す前に `db/20261230_member_daihyo_tanto.sql` を test と public の両方で済ませておく**。test に無いと 03 が止まり、
public だけに無いと 06（test → public）でこの 2 列が写らない。新システムで先に入れた値は、現行の値で上書きされる。
新システムにしか無かった顧客・住所は消える（03 の最後に一覧が出る）。必要なものは現行に登録してから次のリハーサルで入れる。

## Web会員ID（手順 11）

おちゃのこ受注取込は、道場会員の注文を顧客マスタの webid（会員ID）で顧客に結び付ける。webid が空だと、道場会員の注文はすべて
「顧客マスタに Web会員ID が無い道場会員のため対象外にした注文」に出て取り込めない（2026-12-15、test で 84 件出た。test の webid が NULL だった）。

- 03 は洗い替え前の新システムの webid を戻すだけなので、もともと空なら空のまま。**移行のたびに 11 を流す**
- 中身は `C:\mwj\MWJAPAN\mwjapan - share\内勤\member.xlsx`の「変換」シート（会員ID → 通販Pro顧客コード）。何度流しても同じ結果。今ある webid は消さず、足りない ID だけ足す（1 人で複数の ID はカンマ区切り）
- member.xlsx に会員が増えたら SQL の VALUES に足す（2026-12-15 に 24172 → 411218 を足して 543 件）
- 06 で test の顧客マスタを public に写すので、リハーサル・本番とも test に流せばよい（public 用はそれ以外で public に直接入れるとき）
- 確認: `SELECT count(*) FROM test.msmember WHERE id = 1 AND webid IS NOT NULL;` が 0 でないこと。おちゃのこ受注取込で CSV を読み、赤い一覧が数件だけになること（残るのは member.xlsx に無い会員）

## 確認項目（リハーサル後）

- おちゃのこ受注取込: 「Web会員ID が無い道場会員」の件数が数件だけか（手順 11）

- 05_finish.sql の件数（CSV の行数と合うか）、他の会社の行が変わっていないか
- 03_member.sql の結果: 内勤担当・納品書タイプが空の顧客、消えた新システムだけの顧客・住所、Amazon の住所の備考（センターコード）
- 04_goods.sql の dry の結果: 変わる列と件数（想定外の列が大量に変わっていないか）
- 受注伝票画面: 顧客を選んだときの担当・配送・納品書タイプの初期値（数件）
- Amazon 受注取込: 取込済みの PO が「取込済み」になるか（cusden に PO が入っているか）、送り状番号の採番
- 新極真のロイヤリティ（/reproyal）: 移行した月の数字が現行と合うか
- 決算資料（/repkessan）: 売上月別・都度売掛・在庫の赤字（USD 原価 1,000 ドル以上 = 通貨誤りの 7 品目 BG14-08/06/10-NV/EN・KK-DM148CV）・Excel 出力
- 在庫・発注チェック（/repcheck）: 現行 Excel（work\抽出 の国内発注在庫・竹島さん売上）と突き合わせ
- 発注勧告（/frmkankoku）: 現行の発注勧告.xlsm の U 列（発注残）と突き合わせ。古い発注残（2011 年ごろの移行データ・2023 年の 3428403 など）の整理
- 移行時点の棚卸（trgtana）
- 請求: 次の締めで計上される掛売伝票・入金の件数（02 の結果）

## test → public の写し方（06_copy_to_public.sql）

test に入れて確認してから、同じ DB の public へ SQL で写す（CSV を 2 回入れるより速く、test と public が確実に同じになる）。

- 伝票・在庫・請求・入金・仕入先・顧客: public の id = comp の行を消して、test の行を入れる
- 商品（msgoods・msgtanka・msgzai）・品目グループ（msggroup）: 主キーで test の値で上書き・無ければ追加。public にだけある品番・グループは残す
  （商品グループは、test が 00TMP なら public のグループを残す）
- 新システムだけの伝票（テスト期間の入力）は public でも消す
- 採番（trnumber）は test の番号に合わせる（public の方が大きければそのまま）
- 列は両方のスキーマにある列だけを列名で当てる（どちらかにしか無い列があっても止まらない）
- 他の会社（id ≠ comp）の行には触らない

public の商品マスタに test より新しい手入力がある場合（サイズ・色など）は、13 の前に知らせてください（上書きしない列を決める）。

## 本番移行のとき（リハーサルとの違い）

- 手順はリハーサルと同じ（test に入れて確認 → 06 で public へ）。確認の時間を短くするため、見る画面と件数を前もって決めておく
- 古い発注残の整理、`db/` の未適用 SQL の public 適用と Hasura の権限
- 現行の入力停止 → 抽出 → 投入 → 確認 → 新システムで入力開始 の時刻を決めておく

## 東海堂のとき（現行 ID 32 → 新 ID 2）

- 抽出 SQL は `db/migration/oracle/*_2.sql`（ID 1 版を、出力 id = 2・条件 id = 32 にしたもの）。ID 1 版と違うところ:

| 抽出 SQL | ID 1 版との違い（旧 work\移行用SQL の SQL と同じ） |
|---|---|
| gtanka_2.sql | tanka9 はそのまま tanka9、cost は 0。通貨はすべて JPY（sbun = '2' の商品も原価が円で入っている。2026-12-13 の CSV で確認） |
| jyuden_2.sql・jyumei_2.sql | 返品は denku > 0 で +20000000（5048394・5046281 だけ +30000000） |
| jyumei_2.sql の原価 | 円で入っているのでそのまま・通貨は JPY（02 の円換算の対象は 0 行）。ID 1 は sbun = 1 を USD の外貨のまま出し、02 が msrate で円にする |
| jyumei_2.sql | denno で分けない（trjyumei1.csv の 1 本。多ければ分けて trjyumei2/3.csv に） |
| zaiko_2.sql・tana_2.sql | 倉庫の絞り込みなし。在庫はマーシャルと同じく日付で 3 本（trzaiko1/2/3.csv）。tana は旧 tana2.sql の条件 id = 2 を 32 に直した |
| goods_2.sql | 追加する商品のグループ 00TMP を、新 ID 2 の商品グループマスタに先に作っておく（comp2_masters.sql が作る） |
| nyuden_2.sql・nyusub_2.sql | 入金伝票。ID 1 版と同じ形（2026-12-31 に ID 1 版も作った） |

### 先にビューを直す（db/20261214_vgstana_comp.sql）

在庫の棚卸ビュー `vgstana` が id = 1 に固定されていて、東海堂の在庫数・受注可能数が棚卸を使わない数になっていた（2026-12-14 に確認）。
**test と public の両方** に `db/20261214_vgstana_comp.sql` を適用する。test のほかのビュー・関数には id = 1 の固定は無かった。

### 先に ID 2 のマスタを作る（comp2_masters.sql）

ID 2 にはシステム的なマスタがほとんど無いので（2026-12-13 に check_comp2_masters.sql で確認）、手順 3 の前に `comp2_masters.sql` を流す。

- 無い行だけを足すので、何度流してもよい。マーシャル（id 1）の行と、画面で直した行は変えない
- 06 はこのマスタを写さないので、**test と public の両方** で流す（先頭の `SET search_path` を替える）
- 分類（大分類・部門・受注方法・入金方法・入金区分・単価区分）・担当者・倉庫・配送方法は、現行 ID 32 の中身
  （`oracle/check_masters_32_data.sql` の 2026-12-13 の結果を埋め込んだもの）。伝票・顧客が現行 ID 32 のコードのまま入るため
- 伝票の状態など新システムだけの分類・配送会社・配送時間・休日・為替レート・00TMP は ID 1 から写す
- 現行で担当者・分類を足したときは、画面で足すか、抽出し直して VALUES に足す
- 別に入れるもの: 振込口座（msskoza）・顧客コードの採番（mcode。顧客を入れてから）・JAN の採番・担当者のログイン用メール・送り状データを出すときの配送方法の設定
- 東海堂では作らないもの: 納品書タイプ・帳票・売上報告の設定・ロイヤリティ・Web・特別単価・加工・在庫表の除外・メニュー

### 商品グループを作って付け替える（comp2_msggroup.sql）

現行には商品グループが無いので、現行の商品一覧（ID 32、2,465 件）を品番の頭でまとめて 244 グループにした。`04_goods.sql`（comp=2）の**後**に流す。

- 無いグループを足し、仮のグループ（00TMP…・OLD）に入っている商品だけを付け替える。画面で付け直した商品・直した名前は変えない。何度流してもよい
- 04 は新しい商品を 00TMP で足すので、04 を流したら毎回流す。現行で増えた商品は、結果の「3 仮のグループに残った商品」に出るので画面で付ける
- 一覧は `work\東海堂移行\東海堂_商品グループ案.xlsx`（グループ一覧・商品の割り当て）

### 2026-12-13 に抽出した CSV

- 元の CSV は `work\東海堂移行\20261213抽出ｃｓｖ`。取り込みには直した写し `work\mig32_20261213` を使う（msvendor.csv はあとから置く）
- 写しで直したところ（抽出 SQL も同じように直したので、次に出す CSV は直さなくてよい）: 通貨 USD → JPY（単価・受注明細）、受注伝票の大分類の前の空白、
  小文字の品番（移動 1 行・棚卸 241 行）、商品マスタに無い品番の行を除く（構成品 67 行・在庫 9 行。在庫の数はすべて 0）、ファイル名（trgtana2・trzaiko1〜3）
- 請求伝票は、顧客 491002「注文なし顧客統合用」に同じ締め日の伝票が複数ある（103 組）。02 で 1 伝票にまとめる（番号は最小、金額は合計）
- 日付が先の年になっている受注が 43 件ある（`work\東海堂移行\受注日付の確認.csv`）。本番の抽出の前に現行で直す

### そのほか

- 抽出する CSV の名前はマーシャルと同じ。ただし trjyuden2.csv・trgtana2.csv（load.ps1 は -Comp 2 のときだけこれを使う）。在庫は両社とも trzaiko1/2/3.csv（日付の範囲で分ける。会社ごとに CSV のフォルダを分ける）
- 03_member.sql の Amazon の固定値は id 1 のときだけ
- 00〜05 はすべて `-v comp=2` / `-Comp 2`。マーシャル（id 1）の行には触らない
- 00_clear.sql は id = 2 の伝票を消す。マーシャルの移行時に残っていたテスト用の id 2 の行もここで消える
