/**
 * 発注外入荷取込（/frmhgnden/csv）: CSV・Excel の解析。DB に触らない。
 * 読む列は 商品コード・数量・備考 だけ（入庫日・倉庫・担当者は画面で入れる）。列の位置は見出しの文字で探す。
 */

/** 列の見出し（どれか 1 つに合えばよい） */
const COLS = { gcode: ['商品コード', '品番', 'gcode'], suu: ['数量', '入庫数', 'suu'], memo: ['備考', 'memo'] };
type Col = keyof typeof COLS;

/** 読まない列のうち、画面の値と食い違うと困るもの（あれば画面に知らせる） */
const IGNORED = ['入庫日', '入荷日', '日付', '倉庫コード', '倉庫', '担当者'];

/** 読んだ 1 行 */
export interface HgnSrc {
  /** ファイルの行番号（1 始まり） */
  row: number;
  gcode: string;
  /** 1 以上の整数でなければ null */
  suu: number | null;
  suuText: string;
  memo: string;
}

const half = (s: string | undefined) => (s ?? '').normalize('NFKC').trim();
const head = (s: string | undefined) => half(s).replace(/[\s*]/g, '').toLowerCase();
const find = (r: string[], k: Col) => r.map(head).findIndex(h => COLS[k].includes(h));

/** 見出しの行（0 始まり。無ければ -1） */
export function findHgnHeader(cells: string[][]): number {
  return cells.slice(0, 20).findIndex(r => find(r, 'gcode') >= 0 && find(r, 'suu') >= 0);
}

/** 読まない列の見出し（入庫日・倉庫・担当者） */
export function ignoredCols(header: string[]): string[] {
  return header.map(head).filter(h => IGNORED.includes(h));
}

/** 見出しの下の行を読む。項目名（gcode など）の行と、商品コードも数量も無い行は飛ばす */
export function readHgn(cells: string[][], header: number): HgnSrc[] {
  const g = find(cells[header], 'gcode'), n = find(cells[header], 'suu'), m = find(cells[header], 'memo');
  const ret: HgnSrc[] = [];
  for (let r = header + 1; r < cells.length; r++) {
    const gcode = half(cells[r][g]), suuText = half(cells[r][n]);
    if (gcode == 'gcode' || (!gcode && !suuText)) {
      continue;
    }
    const suu = Number(suuText.replace(/,/g, '') || NaN);
    ret.push({
      row: r + 1, gcode: gcode.toUpperCase(), suu: Number.isInteger(suu) && suu > 0 ? suu : null, suuText, memo: m < 0 ? '' : (cells[r][m] ?? '').trim()
    });
  }
  return ret;
}
