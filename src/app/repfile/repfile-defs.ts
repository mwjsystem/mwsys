/**
 * ファイル出力の定義。現行（通販Pro）のファイル出力設定（FILEMST / FILEINPUT / FILEFIELD）のうち、使うと聞いた番号を写したもの。
 *   5・51（杉原）、417〜450・607〜624・7002（堀）
 */
/** 条件: [項目, 種類（0 単独 / 1 範囲 / 2 固定）, 固定の値] */
export type FileFilter = [string, number, string?];
/** 出力する列: [見出し, 項目（repfile.service の value）, 型（0 数値 / 1 文字）, 並べ替えの順（0 は無し）, 書式] */
export type FileCol = [string, string, number, number?, string?];
export interface FileDef {
  code: number;
  name: string;
  file: string;
  /** 省略 = 受注、hat = 発注 */
  kind?: 'hat';
  filters: FileFilter[];
  cols: FileCol[];
}

export const FILE_DEFS: FileDef[] = [
  {
    code: 5, name: '佐川急便出荷データ作成（簡易楽天取込用）', file: 'rakuten.csv',
    filters: [['yday', 1], ['bcode', 2, '01'], ['bkcode', 2, '02']],
    cols: [
      ['注文番号', 'd.cusden', 1], ['お荷物伝票番号', 'd.okurino', 1], ['発送日', 'd.sday', 0, 0, 'yyyymmdd'], ['配送会社', 'const', 1, 0, '1002'], ['送付先ID', 'blank', 1],
      ['発送明細ID', 'blank', 1]
    ]
  },
  {
    code: 51, name: '出荷リスト出力', file: '出荷リスト出力.csv',
    filters: [['yday', 0], ['tcode', 0]],
    cols: [
      ['出荷予定日', 'd.yday', 0], ['伝票番号', 'd.denno', 0], ['名称', 'blank', 1], ['名称', 'blank', 1], ['受注氏名', 'mname', 1], ['氏名（別納品可）', 'nadrs.adrname', 1],
      ['送り状番号', 'd.okurino', 1], ['ﾌﾘｰﾒﾓ1', 'd.cusden', 1]
    ]
  },
  {
    code: 417, name: '受注一覧　大分類（受注先住所）', file: '受注一覧.csv',
    filters: [['uday', 1], ['mdai', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0],
      ['住所１＋２＋３＋４', 'madrs.adr', 1]
    ]
  },
  {
    code: 418, name: '受注一覧　大分類', file: '受注一覧.csv',
    filters: [['uday', 1], ['mdai', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 419, name: '受注一覧　売上日', file: '受注一覧.csv',
    filters: [['uday', 1]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['名称', 'mdainame', 1], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4],
      ['名称', 'dainame', 1, 5], ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['受付日', 'd.day', 0],
      ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1],
      ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 420, name: '受注一覧', file: '受注一覧.csv',
    filters: [['uday', 1], ['mcode', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 421, name: '受注一覧（出荷予定日）', file: '受注一覧.csv',
    filters: [['yday', 1], ['mcode', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 1], ['行番号', 'l.line', 0, 2], ['受注先コード', 'd.mcode', 1, 3], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 4], ['氏名', 'nname', 1, 5],
      ['納品先区分', 'nadrname', 1, 6], ['名称', 'dainame', 1], ['名称', 'chuname', 1], ['名称', 'tname1', 1], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1],
      ['売上日', 'd.uday', 1, 0, 'yyyy/MM/dd'], ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0],
      ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['送り状番号', 'd.okurino', 1], ['受付日', 'd.day', 1, 0, 'yyyy/MM/dd'],
      ['出荷予定日', 'd.yday', 1, 0, 'yyyy/MM/dd'], ['出荷日', 'd.sday', 1, 0, 'yyyy/MM/dd']
    ]
  },
  {
    code: 422, name: '受注一覧（顧客範囲）', file: '受注一覧.csv',
    filters: [['uday', 1], ['mcode', 1]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['税込金額', 'l.tinmoney', 0],
      ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1], ['伝票備考３', 'blank', 1]
    ]
  },
  {
    code: 423, name: '営業担当別売上', file: '営業担当別売上.csv',
    filters: [['uday', 1], ['tcode1', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['フリーコード１', 'm.daibunrui', 1, 2], ['名称', 'dainame', 1, 3], ['フリーコード２', 'm.chubunrui', 1, 4], ['名称', 'chuname', 1, 5],
      ['住所１＋２＋３＋４', 'madrs.adr', 1], ['郵便番号', 'madrs.zip', 1], ['電話番号', 'madrs.tel', 1], ['受注額計', 'd.total', 0]
    ]
  },
  {
    code: 424, name: '受注一覧（顧客範囲）伝票売上合計のみ', file: '受注一覧.csv',
    filters: [['uday', 1], ['mcode', 1]],
    cols: [
      ['売上日', 'd.uday', 0], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1], ['伝票備考３', 'blank', 1], ['伝票合計', 'd.total', 0], ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 425, name: '受注一覧（顧客範囲）伝票売上合計,受注先コード', file: '受注一覧.csv',
    filters: [['uday', 1], ['mcode', 1]],
    cols: [
      ['売上日', 'd.uday', 0], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1], ['伝票備考３', 'blank', 1], ['伝票合計', 'd.total', 0], ['受注先コード', 'd.mcode', 1],
      ['原価', 'l.genka', 0]
    ]
  },
  {
    code: 426, name: '受注一覧　倉庫コード', file: '受注一覧.csv',
    filters: [['uday', 1], ['scode', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0],
      ['名称', 'pname', 1]
    ]
  },
  {
    code: 427, name: '受注一覧　商品コード', file: '受注一覧　商品コード.csv',
    filters: [['uday', 1], ['gcode', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0],
      ['住所１＋２＋３＋４', 'nadrs.adr', 1]
    ]
  },
  {
    code: 428, name: '受注一覧　商品コード仮', file: '受注一覧　商品コード.csv',
    filters: [['day', 1], ['gcode', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0],
      ['住所１＋２＋３＋４', 'nadrs.adr', 1], ['氏名', 'tname', 1]
    ]
  },
  {
    code: 429, name: '受注一覧　出荷日', file: '受注一覧.csv',
    filters: [['sday', 1]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['住所１', 'nadrs.adr1', 1, 2], ['地域コード', 'blank', 1], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4],
      ['名称', 'dainame', 1, 5], ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['受付日', 'd.day', 0],
      ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1],
      ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 442, name: '団体組織別売上 (団体組織105新極用）', file: '団体組織別売上 (団体組織105新極用）.csv',
    filters: [['uday', 1], ['dantai', 2, '105']],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['受注先', 'mname', 1, 4], ['商品コード', 'l.gcode', 1, 5],
      ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1],
      ['仕入金額', '-l.toutmoney', 1, 0, '=@@@@@@@@@@@@@*.51'], ['税抜単価', 'l.touttanka', 0], ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0],
      ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd'],
      ['住所１', 'madrs.adr1', 1], ['住所２', 'madrs.adr2', 1], ['住所３', 'madrs.adr3', 1], ['住所４', 'madrs.adr4', 1], ['住所１＋２＋３＋４', 'madrs.adr', 1]
    ]
  },
  {
    code: 443, name: '団体組織別売上 (受注先コード指定無）', file: '団体組織別売上 (受注先コード指定無）.csv',
    filters: [['uday', 1], ['dantai', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['受注先', 'mname', 1, 4], ['商品コード', 'l.gcode', 1, 5],
      ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1],
      ['仕入金額', '-l.toutmoney', 1, 0, '=@@@@@@@@@@@@@*.51'], ['税抜単価', 'l.touttanka', 0], ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0],
      ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd']
    ]
  },
  {
    code: 444, name: '請求金額照合', file: '請求金額照合.csv',
    filters: [['scde', 0], ['uday', 1]],
    cols: [
      ['伝票備考１', 'd.dmemo', 1], ['伝票番号', 'd.denno', 0], ['伝票区分（文字）', 'denkuname', 1], ['伝票合計', '-d.total', 0], ['消費税合計', '-d.taxtotal', 0],
      ['調整額', '-tyousei', 0], ['値引合計', '-d.nebiki', 0]
    ]
  },
  {
    code: 445, name: '商品別受付日一覧', file: '商品別受付日一覧.csv',
    filters: [['day', 1], ['gcode', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 1], ['受注先コード', 'd.mcode', 1, 2], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 3], ['氏名', 'nname', 1, 4], ['納品先区分', 'nadrname', 1, 5],
      ['名称', 'dainame', 1, 6], ['名称', 'chuname', 1, 7], ['名称', 'tname1', 1, 8], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['受付日', 'd.day', 0],
      ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1],
      ['数量', 'l.suu', 0]
    ]
  },
  {
    code: 446, name: '団体組織別売上 (売上日版）', file: '団体組織別売上 .csv',
    filters: [['uday', 1], ['dantai', 0], ['mcode', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['受注先', 'mname', 1, 4], ['商品コード', 'l.gcode', 1, 5],
      ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1],
      ['仕入金額', '-l.toutmoney', 1, 0, '=@@@@@@@@@@@@@*.51'], ['税抜単価', 'l.touttanka', 0], ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0],
      ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd']
    ]
  },
  {
    code: 447, name: '受注一覧（営業担当者別）', file: '受注一覧（営業担当者別）.csv',
    filters: [['uday', 1], ['tcode1', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['名称', 'blank', 1]
    ]
  },
  {
    code: 448, name: '団体組織　売上 (売上日版）', file: '団体組織別売上 .csv',
    filters: [['uday', 1], ['dantai', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['受注先', 'mname', 1, 4], ['商品コード', 'l.gcode', 1, 5],
      ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1],
      ['仕入金額', '-l.toutmoney', 1, 0, '=@@@@@@@@@@@@@*.51'], ['税抜単価', 'l.touttanka', 0], ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0],
      ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd']
    ]
  },
  {
    code: 449, name: '受注一覧 北海道', file: '受注一覧 北海道.csv',
    filters: [['uday', 1], ['dai', 1]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0],
      ['住所１＋２＋３＋４', 'madrs.adr', 1], ['フリーコード１', 'm.daibunrui', 1], ['名称', 'mdainame', 1], ['フリーコード２', 'm.chubunrui', 1], ['名称', 'mchuname', 1],
      ['フリーコード３', 'm.tcode1', 1], ['名称', 'mtname1', 1]
    ]
  },
  {
    code: 450, name: '団体組織別売上', file: '団体組織別売上 .csv',
    filters: [['uday', 1], ['dantai', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['受注先', 'mname', 1, 4], ['商品コード', 'l.gcode', 1, 5],
      ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1],
      ['仕入金額', '-l.toutmoney', 1, 0, '=@@@@@@@@@@@@@*.51'], ['税抜単価', 'l.touttanka', 0], ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0],
      ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd'],
      ['住所１＋２＋３＋４', 'madrs.adr', 1]
    ]
  },
  {
    code: 607, name: '受注先売上', file: '受注先売上.csv',
    filters: [['scde', 0], ['uday', 1]],
    cols: [
      ['売上日', 'd.uday', 1, 2, 'yyyy/mm/dd'], ['伝票番号', 'd.denno', 0], ['伝票区分（文字）', 'denkuname', 1], ['伝票合計', '-d.total', 0], ['消費税合計', '-d.taxtotal', 0],
      ['送料合計', '-d.souryou', 0], ['値引合計', '-d.nebiki', 0], ['取引区分', 'torikbn', 0]
    ]
  },
  {
    code: 608, name: '営業担当商品明細', file: '営業担当商品明細.csv',
    filters: [['tcode1', 0], ['uday', 1]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量（返品マイナス）', '-l.suu', 0], ['単価', 'l.tanka', 0]
    ]
  },
  {
    code: 609, name: '営業担当売上一覧', file: '営業担当売上一覧.csv',
    filters: [['tcode1', 0], ['uday', 1]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['伝票区分（文字）', 'denkuname', 1], ['受注先コード', 'd.mcode', 1], ['氏名', 'mname', 1], ['伝票合計', '-d.total', 0],
      ['消費税合計', '-d.taxtotal', 0], ['送料合計', '-d.souryou', 0], ['値引合計', '-d.nebiki', 0], ['商品合計(税抜)', '-d.gtotalzn', 0], ['手数料合計(税抜)', '-d.tesuzn', 0],
      ['送料合計(税抜)', '-d.soryozn', 0], ['値引合計(税抜)', '-d.nebikizn', 0], ['内税消費税', '-d.utax', 0], ['内税対象額', '-d.uttotal', 0], ['非課税対象額', '-d.httotal', 0],
      ['調整額', '-tyousei', 0]
    ]
  },
  {
    code: 610, name: '営業担当売上一覧別納あり', file: '営業担当売上一覧別納あり.csv',
    filters: [['tcode1', 0], ['uday', 1]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['伝票区分（文字）', 'denkuname', 1], ['受注先コード', 'd.mcode', 1], ['氏名', 'mname', 1], ['氏名', 'nname', 1],
      ['伝票合計', '-d.total', 0], ['消費税合計', '-d.taxtotal', 0], ['送料合計', '-d.souryou', 0], ['値引合計', '-d.nebiki', 0], ['商品合計(税抜)', '-d.gtotalzn', 0],
      ['手数料合計(税抜)', '-d.tesuzn', 0], ['送料合計(税抜)', '-d.soryozn', 0], ['値引合計(税抜)', '-d.nebikizn', 0], ['内税消費税', '-d.utax', 0], ['内税対象額', '-d.uttotal', 0],
      ['非課税対象額', '-d.httotal', 0], ['調整額', '-tyousei', 0]
    ]
  },
  {
    code: 611, name: '部門コード売り上げ', file: '部門コード売り上げ.csv',
    filters: [['uday', 1], ['chu', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['氏名', 'mname', 1, 4], ['商品コード', 'l.gcode', 1, 5],
      ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1],
      ['仕入金額', '-l.toutmoney', 1, 0, '=@@@@@@@@@@@@@*.51'], ['税抜単価', 'l.touttanka', 0], ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0],
      ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd']
    ]
  },
  {
    code: 612, name: '受注一覧　別納品', file: '受注一覧 別納品.csv',
    filters: [['uday', 1], ['mcode', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['正式名称（別納品可）', 'nadrs.adrname', 1],
      ['別納品ﾏｽﾀｰ備考１', 'nadrs.nmemo', 1], ['郵便番号', 'nadrs.zip', 1], ['住所１＋２＋３＋４', 'nadrs.adr', 1], ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 613, name: '受注先商品売上（単独）', file: '受注先商品売上（単独）.csv',
    filters: [['mcode', 0], ['uday', 1], ['gcode', 0]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['伝票区分（文字）', 'denkuname', 1], ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1],
      ['数量（返品マイナス）', '-l.suu', 0]
    ]
  },
  {
    code: 614, name: '大分類コード売り上げ', file: '大分類コード売り上げ.csv',
    filters: [['uday', 1], ['dai', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['氏名', 'mname', 1, 4], ['商品コード', 'l.gcode', 1, 5],
      ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['名称', 'chuname', 1], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1],
      ['税抜単価', 'l.touttanka', 0], ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0], ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1],
      ['名称', 'blank', 1], ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd'], ['住所４', 'madrs.adr4', 1], ['税込単価', 'l.tintanka', 0]
    ]
  },
  {
    code: 615, name: '大分類コード売り上げ（受注先コード）', file: '大分類コード売り上げ（受注先コード）.csv',
    filters: [['uday', 1], ['dai', 0]],
    cols: [
      ['伝票番号', 'd.denno', 0, 2], ['担当者コード', 'd.tcode1', 1, 3], ['担当者', 'tname1', 1, 6], ['受注先コード', 'd.mcode', 1, 9], ['氏名', 'mname', 1, 4],
      ['商品コード', 'l.gcode', 1, 5], ['商品名', 'gname', 1, 1], ['数量', 'l.suu', 0, 7], ['伝票区分（文字）', 'denkuname', 1, 8], ['名称', 'chuname', 1],
      ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1], ['仕入金額', '-l.toutmoney', 1, 0, '=@@@@@@@@@@@@@*.51'], ['税抜単価', 'l.touttanka', 0],
      ['税抜金額(返品ﾏｲﾅｽ)', '-l.toutmoney', 0], ['消費税金額(返品ﾏｲﾅｽ)', '-l.taxmoney', 0], ['税区分', 'l.mtax', 0], ['名称', 'blank', 1], ['名称', 'blank', 1],
      ['売上日', 'd.uday', 1, 0, 'yyyy/mm/dd']
    ]
  },
  {
    code: 616, name: '商品別売上顧客(商品ｺｰﾄﾞ)', file: '商品別売上顧客(商品ｺｰﾄﾞ).csv',
    filters: [['uday', 1], ['gcode', 0]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['受注先コード', 'd.mcode', 1], ['氏名', 'mname', 1], ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1],
      ['数量（返品マイナス）', '-l.suu', 0]
    ]
  },
  {
    code: 617, name: '商品別売上顧客(ｶﾃｺﾞﾘｰ)', file: '商品別売上顧客(ｶﾃｺﾞﾘｰ).csv',
    filters: [['uday', 1], ['category', 0]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['受注先コード', 'd.mcode', 1], ['氏名', 'mname', 1], ['伝票区分（文字）', 'denkuname', 1], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量（返品マイナス）', '-l.suu', 0], ['金額', 'l.money', 0], ['金額（返品マイナス）', '-l.money', 0], ['住所１', 'nadrs.adr1', 1],
      ['氏名（別納品可）', 'nadrs.adrname', 1]
    ]
  },
  {
    code: 618, name: '商品別売上顧客(商品ｺｰﾄﾞ)担当者追加', file: '商品別売上顧客(商品ｺｰﾄﾞ)担当者追加.csv',
    filters: [['uday', 1], ['gcode', 0]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['受注先コード', 'd.mcode', 1], ['伝票番号', 'd.denno', 0], ['氏名', 'mname', 1], ['伝票区分（文字）', 'denkuname', 1], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量（返品マイナス）', '-l.suu', 0], ['名称', 'mtname1', 1], ['住所１＋２＋３＋４', 'madrs.adr', 1]
    ]
  },
  {
    code: 619, name: '受注一覧　大分類　範囲', file: '受注一覧.csv',
    filters: [['uday', 1], ['mdai', 1]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4], ['名称', 'dainame', 1, 5],
      ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['売上日', 'd.uday', 0], ['商品コード', 'l.gcode', 1],
      ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1], ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 620, name: '受注一覧（顧客範囲）180810', file: '受注一覧.csv',
    filters: [['day', 1], ['dantai', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['氏名', 'mname', 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4],
      ['名称', 'dainame', 1, 5], ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['受付日', 'd.day', 0],
      ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1],
      ['税込金額', 'l.tinmoney', 0], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1], ['伝票備考３', 'blank', 1]
    ]
  },
  {
    code: 621, name: '受注一覧', file: '受注一覧.csv',
    filters: [['day', 1]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['氏名', 'mname', 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4],
      ['名称', 'dainame', 1, 5], ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['受付日', 'd.day', 0],
      ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1],
      ['伝票番号', 'd.denno', 0]
    ]
  },
  {
    code: 622, name: '受注一覧　伝票備考', file: '受注一覧　伝票備考.csv',
    filters: [['uday', 1], ['category', 0]],
    cols: [
      ['受注先コード', 'd.mcode', 1, 1], ['氏名', 'mname', 1], ['納品先ｺｰﾄﾞ', 'd.ncode', 1, 2], ['氏名', 'nname', 1, 3], ['納品先区分', 'nadrname', 1, 4],
      ['名称', 'dainame', 1, 5], ['名称', 'chuname', 1, 6], ['名称', 'tname1', 1, 7], ['伝票区分（文字）', 'denkuname', 1], ['名称', 'blank', 1], ['受付日', 'd.day', 0],
      ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量', 'l.suu', 0], ['単価', 'l.tanka', 0], ['税抜金額', 'l.toutmoney', 0], ['備考', 'l.mmemo', 1],
      ['伝票番号', 'd.denno', 0], ['送り状備考１', 'd.omemo', 1], ['送り状備考２', 'blank', 1], ['伝票備考１', 'd.dmemo', 1], ['伝票備考２', 'blank', 1], ['伝票備考３', 'blank', 1],
      ['納品書備考１', 'd.nmemo', 1], ['納品書備考２', 'blank', 1], ['担当者ｺｰﾄﾞ', 'd.tcode', 1], ['氏名', 'tname', 1], ['住所１', 'madrs.adr1', 1]
    ]
  },
  {
    code: 623, name: '商品別売上顧客(商品ｺｰﾄﾞ、担当者)', file: '商品別売上顧客(商品ｺｰﾄﾞ).csv',
    filters: [['uday', 1], ['gcode', 0]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['受注先コード', 'd.mcode', 1], ['氏名', 'mname', 1], ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1],
      ['数量（返品マイナス）', '-l.suu', 0], ['住所１＋２＋３＋４', 'sadrs.adr', 1], ['名称', 'mtname1', 1]
    ]
  },
  {
    code: 624, name: '商品別売上顧客(ｶﾃｺﾞﾘｰ),住所', file: '商品別売上顧客(ｶﾃｺﾞﾘｰ).csv',
    filters: [['uday', 1], ['category', 0]],
    cols: [
      ['売上日', 'd.uday', 0, 2], ['伝票番号', 'd.denno', 0], ['受注先コード', 'd.mcode', 1], ['氏名', 'mname', 1], ['氏名（別納品可）', 'nadrs.adrname', 1],
      ['住所１＋２＋３＋４', 'nadrs.adr', 1], ['伝票区分（文字）', 'denkuname', 1], ['商品コード', 'l.gcode', 1], ['名称', 'gname', 1], ['数量（返品マイナス）', '-l.suu', 0],
      ['金額', 'l.money', 0], ['金額（返品マイナス）', '-l.money', 0], ['住所１', 'nadrs.adr1', 1]
    ]
  },
  {
    code: 7002, name: '発注書出力By番号金額なし', file: '発注書出力By番号金額なし.csv', kind: 'hat',
    filters: [['hdenno', 1]],
    cols: [
      ['伝票番号', 'h.denno', 0, 1], ['行番号', 'b.line', 0, 2], ['発注日', 'h.day', 1, 0, 'YYYY/MM/DD'], ['商品コード', 'b.gcode', 1], ['商品名', 'hgname', 1],
      ['数量', 'b.suu', 0], ['単位', 'unit', 1], ['入荷予定日', 'b.yday', 1, 0, 'YYYY/MM/DD'], ['入荷確定区分(文字)', 'ydayname', 1], ['明細備考', 'b.mmemo', 1],
      ['海外発注品番', 'hgcode', 1], ['仕入先コード', 'h.vcode', 1], ['仕入先名', 'vname', 1], ['明細備考', 'b.mmemo', 1]
    ]
  }
];
