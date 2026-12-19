/**
 * 発注外入荷取込（/frmhgnden/csv）: CSV・Excel の解析。DB に触らない。
 * 1 行目が日本語の見出し、2 行目が項目名（ID・day・scode …）、3 行目からがデータ（項目名の行は無くてもよい）。
 * 列の位置は決め打ちせず、見出しの文字で探す。
 */
import { toDay } from './../frmtaikai/taikai-parse';

/** 列の見出し（どれか 1 つに合えばよい） */
const COLS = {
  id: ['会社', 'id'], day: ['入庫日', '入荷日', '日付', 'day'], scode: ['倉庫コード', '倉庫', 'scode'], tcode: ['担当者', '担当者コード', 'tcode'],
  line: ['明細番号', '行番号', 'line'], gcode: ['商品コード', '品番', 'gcode'], suu: ['数量', '入庫数', 'suu'], memo: ['備考', 'memo']
};
type Col = keyof typeof COLS;
const KEYS = Object.keys(COLS) as Col[];
const NEED: Col[] = ['day', 'scode', 'gcode', 'suu'];

/** 読んだ 1 行（文字を整えただけ） */
export interface HgnSrc {
  /** ファイルの行番号（1 始まり） */
  row: number;
  id: string; day: string | null; dayText: string; scode: string; tcode: string; line: number | null; gcode: string;
  /** 1 以上の整数でなければ null */
  suu: number | null; suuText: string; memo: string;
}

const half = (s: string | undefined) => (s ?? '').normalize('NFKC').trim();
const head = (s: string | undefined) => half(s).replace(/[\s*]/g, '').toLowerCase();
const find = (r: string[], k: Col) => r.map(head).findIndex(h => COLS[k].includes(h));

/** 見出しの行（0 始まり。無ければ -1） */
export function findHgnHeader(cells: string[][]): number {
  return cells.slice(0, 20).findIndex(r => NEED.every(k => find(r, k) >= 0));
}

/** 日付（2027/1/5・2027-01-05・20270105・Excel の日付）。無い日付は null */
function hgnDay(s: string): string | null {
  const m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  const t = toDay(m ? m.slice(1).join('-') : s.replace(/[年月.]/g, '-').replace('日', ''));
  if (!t) {
    return null;
  }
  const d = new Date(t + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) == t ? t : null;
}

/** 見出しの下の行を読む。項目名の行と、商品コードも数量も無い行は飛ばす */
export function readHgn(cells: string[][], header: number): HgnSrc[] {
  const at = Object.fromEntries(KEYS.map(k => [k, find(cells[header], k)])) as Record<Col, number>;
  const ret: HgnSrc[] = [];
  for (let r = header + 1; r < cells.length; r++) {
    const v = (k: Col) => at[k] < 0 ? '' : half(cells[r][at[k]]);
    if (v('gcode').toLowerCase() == 'gcode' || (!v('gcode') && !v('suu'))) {
      continue;
    }
    const suu = Number(v('suu').replace(/,/g, '') || NaN);
    const line = Number(v('line') || NaN);
    ret.push({
      row: r + 1, id: v('id'), day: hgnDay(v('day')), dayText: v('day'), scode: v('scode'), tcode: v('tcode'),
      line: Number.isInteger(line) ? line : null, gcode: v('gcode').toUpperCase(),
      suu: Number.isInteger(suu) && suu > 0 ? suu : null, suuText: v('suu'), memo: at.memo < 0 ? '' : (cells[r][at.memo] ?? '').trim()
    });
  }
  return ret;
}

/**
 * コードを一覧から探す。合うものが無いときは、Excel で頭の 0 が消えたとみて数で探す（1 → 001）。
 * 数で 2 つ以上に合うとき（倉庫の 01 と 001 など）は、決められないので候補を全部返す
 */
export function matchCode(s: string, codes: string[]): string[] {
  if (codes.includes(s)) {
    return [s];
  }
  return /^\d+$/.test(s) ? codes.filter(c => /^\d+$/.test(c) && Number(c) == Number(s)) : [];
}

/**
 * 伝票に分ける。日付・倉庫・担当者が同じ行を 1 枚にする。
 * 同じ組み合わせの中で明細番号がもう一度出てきたら（1 に戻ったときなど）、次の伝票にする
 */
export function splitDens(src: HgnSrc[]): HgnSrc[][] {
  const dens: HgnSrc[][] = [];
  const cur = new Map<string, HgnSrc[]>();
  for (const s of src) {
    const k = [s.day ?? s.dayText, s.scode, s.tcode].join('\t');
    let d = cur.get(k);
    if (!d || (s.line != null && d.some(e => e.line == s.line))) {
      d = [];
      cur.set(k, d);
      dens.push(d);
    }
    d.push(s);
  }
  // 明細番号が全部あるときは、その順に並べる
  return dens.map(d => d.every(e => e.line != null) ? [...d].sort((a, b) => a.line! - b.line!) : d);
}
