/**
 * 新規品番取込: 商品規格書の「登録用」シートの解析とチェック。DB に触らない。
 * 列の位置は決め打ちせず、見出しの行（「商品コード」と「定価(税抜)」がある行）の文字で探す。
 */
import { toNum, yen } from './price-parse';
import { janOk } from './../services/jan.service';

/** 列の名前（見出しの文字。* と空白は無視する） */
const COLS = {
  code: '品番', name: '商品名(グループ)', kana: 'フリガナ', category: 'カテゴリ', subcat: 'サブカテゴリ', vcode: '仕入先コード', sozai: '素材',
  gcode: '商品コード', gtext: '商品名', size: 'サイズ', color: '色', unit: '単位', jan: 'JANコード', send: '送料区分', koguchi: '個口数', max: '1個口最大',
  weight: '重量kg', lot: '発注ロット', vgcode: '海外品番', teika: '定価(税抜)', dojo: '道場(税抜)', hojin: '法人(税抜)', fc: 'FC(税抜)',
  cost: '営業原価(円)', genka: '仕入原価', currency: '原価通貨', taxrate: '消費税率', day: '価格の開始日'
} as const;
type Col = keyof typeof COLS;
const KEYS = Object.keys(COLS) as Col[];
const NEED: Col[] = ['code', 'name', 'category', 'subcat', 'gcode', 'gtext', 'unit', 'teika', 'dojo', 'hojin', 'fc'];

/** 価格の開始日が空のとき */
const DEFAULT_DAY = '2000-01-01';

/** 商品グループに入れる値 */
export interface NewGroup { code: string; name: string; kana: string; category: string; subcat: string; vcode: string | null; sozai: string | null }

/** 取り込む 1 商品 */
export interface NewRow {
  /** シートの行番号（1 始まり） */
  row: number;
  code: string; gcode: string; gtext: string; size: string | null; color: string | null; unit: string; jan: string;
  /** JAN が空だったので自動で付ける */
  autoJan: boolean;
  send: string | null; koguchi: number | null; max: number | null; weight: number | null; lot: number | null; vgcode: string | null;
  teika: number; dojo: number; hojin: number; fc: number; cost: number; genka: number; currency: string; taxrate: string; day: string;
  errs: string[];
  warns: string[];
  /** 商品マスタに登録済み（取り込まない） */
  exists: boolean;
}

/** チェックに使う、マスタの中身 */
export interface Master {
  category: Map<string, string>;
  subcat: Map<string, string>;
  vendors: Set<string>;
  /** 登録済みの商品グループ → 名称 */
  groups: Map<string, string>;
  /** 登録済みの商品コード → グループ */
  goods: Map<string, string>;
  /** 使っている JAN → 商品コード */
  jans: Map<string, string>;
  kana: (s: string) => string;
}

const half = (s: string) => s.normalize('NFKC').trim();
const head = (s: string) => half(s ?? '').replace(/[\s*]/g, '');
const upper = (s: string) => half(s).toUpperCase();

/** 見出しの行（0 始まり。無ければ -1） */
export function findNewHeader(cells: string[][], limit = 20): number {
  return cells.slice(0, limit).findIndex(r => {
    const h = r.map(head);
    return h.includes(head(COLS.gcode)) && h.includes(head(COLS.teika));
  });
}

export type Src = Record<Col, string> & { row: number };

/** 見出しの下の行を読む。品番・商品コード・商品名がどれも空の行と、入れ方の説明の行は飛ばす */
export function readNewRows(cells: string[][], header: number): Src[] {
  const h = cells[header].map(head);
  const at = Object.fromEntries(KEYS.map(k => [k, h.indexOf(head(COLS[k]))])) as Record<Col, number>;
  const lack = NEED.filter(k => at[k] < 0);
  if (lack.length) {
    throw new Error('見出しの列がありません: ' + lack.map(k => COLS[k]).join('、'));
  }
  const ret: Src[] = [];
  for (let r = header + 1; r < cells.length; r++) {
    const s = { row: r + 1 } as Src;
    KEYS.forEach(k => s[k] = at[k] < 0 ? '' : (cells[r]?.[at[k]] ?? '').trim());
    const note = r == header + 1 && /[。、ごと]/.test(s.gcode);
    if (!note && (s.code || s.gcode || s.gtext)) {
      ret.push(s);
    }
  }
  return ret;
}

/** チェックの前に、マスタを探すためのコード */
export function keysOf(src: Src[]) {
  const uniq = (f: (s: Src) => string) => [...new Set(src.map(f).filter(v => v))];
  return { codes: uniq(s => upper(s.code)), gcodes: uniq(s => upper(s.gcode)), jans: uniq(s => half(s.jan)) };
}

/** 「06 帯・道着」「06」「帯・道着」のどれでも、区分の値にする */
function kbnValue(s: string, m: Map<string, string>): string | null {
  const t = half(s);
  const v = t.split(/\s+/)[0];
  if (m.has(v)) {
    return v;
  }
  return t ? [...m].find(([, n]) => half(n) == t)?.[0] ?? null : null;
}

/** 日付（Excel の日付・2026/1/5・2026-01-05・20260105）。読めなければ null */
function toDay(s: string): string | null {
  const t = half(s);
  const m = t.match(/^(\d{4})(\d{2})(\d{2})$/) ?? t.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(T.*)?$/);
  if (!m) {
    return null;
  }
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() == +m[2] - 1 && d.getUTCDate() == +m[3] ? d.toISOString().slice(0, 10) : null;
}

/** 消費税率。空は 10。パーセント表示のセル（0.1・0.08）も読む。8・10 でなければ null */
function toRate(s: string): string | null {
  const t = half(s).replace('%', '');
  const n = t == '' ? 10 : toNum(t);
  const r = n != null && n > 0 && n < 1 ? Math.round(n * 100) : n;
  return r == 8 || r == 10 ? String(r) : null;
}

/** 1 行ずつ確かめて、登録する値にする。groups は新しく作るグループだけ */
export function buildNew(src: Src[], m: Master): { rows: NewRow[]; groups: NewGroup[] } {
  const groups = new Map<string, NewGroup>();
  const gerrs = new Map<string, string[]>();
  // ---- グループ（同じ品番の行に書いてある値。最初の行だけでよい）
  for (const code of keysOf(src).codes) {
    if (m.groups.has(code)) {
      continue;
    }
    const mine = src.filter(s => upper(s.code) == code);
    const errs: string[] = [];
    const pick = (k: Col) => {
      const v = [...new Set(mine.map(s => s[k]).filter(x => x))];
      if (v.length > 1) {
        errs.push('同じ品番の行で「' + COLS[k] + '」が違います（' + v.slice(0, 3).join(' / ') + '）');
      }
      return v[0] ?? '';
    };
    const name = pick('name'), kana = pick('kana'), cat = pick('category'), sub = pick('subcat'), ven = half(pick('vcode')), sozai = pick('sozai');
    const category = kbnValue(cat, m.category), subcat = kbnValue(sub, m.subcat);
    if (!name) {
      errs.push('「商品名（グループ）」がありません');
    }
    if (!category) {
      errs.push(cat ? 'カテゴリ「' + cat + '」は一覧にありません' : 'カテゴリがありません');
    }
    if (!subcat) {
      errs.push(sub ? 'サブカテゴリ「' + sub + '」は一覧にありません' : 'サブカテゴリがありません');
    } else if (category && !subcat.startsWith(category)) {
      errs.push('サブカテゴリ「' + sub + '」は、カテゴリ「' + cat + '」のものではありません');
    }
    // Excel で頭の 0 が消えた仕入先コード（10003 → 010003）も読む
    const vcode = ven ? [ven, ven.padStart(6, '0')].find(v => m.vendors.has(v)) ?? null : null;
    if (ven && !vcode) {
      errs.push('仕入先コード「' + ven + '」は仕入先マスタにありません');
    }
    if (!kana && /[一-龠々]/.test(name)) {
      errs.push('商品名に漢字があるので、フリガナを入れてください');
    }
    gerrs.set(code, errs);
    groups.set(code, { code, name, kana: m.kana(kana || name), category: category ?? '', subcat: subcat ?? '', vcode, sozai: sozai || null });
  }
  // ---- 商品
  const count = (f: (s: Src) => string) => src.reduce((a, s) => a.set(f(s), (a.get(f(s)) ?? 0) + 1), new Map<string, number>());
  const nG = count(s => upper(s.gcode)), nJ = count(s => half(s.jan));
  const rows = src.map(s => {
    const errs: string[] = [], warns: string[] = [];
    const code = upper(s.code), gcode = upper(s.gcode), jan = half(s.jan);
    const num = (k: Col, need = false, int = false): number | null => {
      const t = half(s[k]);
      const n = toNum(t);
      if (n == null ? t != '' : n < 0 || (int && !Number.isInteger(n))) {
        errs.push('「' + COLS[k] + '」の「' + s[k] + '」は' + (int ? '整数' : '数') + 'ではありません');
      } else if (need && !n) {
        errs.push('「' + COLS[k] + '」がありません');
      }
      return n;
    };
    const exists = m.goods.has(gcode);
    if (!code) {
      errs.push('品番がありません');
    }
    if (!gcode) {
      errs.push('商品コードがありません');
    } else if (/[^\x21-\x7e]/.test(gcode)) {
      errs.push('商品コードに、空白や日本語は使えません');
    } else if ((nG.get(gcode) ?? 0) > 1) {
      errs.push('商品コードが、シートの中に 2 回以上あります');
    }
    if (!s.gtext) {
      errs.push('商品名がありません');
    }
    if (!s.unit) {
      errs.push('単位がありません');
    }
    const teika = num('teika', true), dojo = num('dojo', true), hojin = num('hojin', true), fc = num('fc', true);
    const cost = num('cost'), genka = num('genka');
    const koguchi = num('koguchi', false, true), max = num('max', false, true), weight = num('weight'), lot = num('lot', false, true);
    if (teika && [dojo, hojin, fc].some(v => v != null && v > teika)) {
      warns.push('定価より高い卸価格があります');
    }
    const send = upper(s.send);
    if (send && !/^[A-L]$/.test(send)) {
      errs.push('送料区分は A～L です');
    }
    const cur = upper(s.currency);
    if (cur && cur != 'JPY' && cur != 'USD') {
      errs.push('原価通貨は JPY か USD です');
    } else if (!cur && genka) {
      errs.push('仕入原価があるときは、原価通貨（JPY・USD）を入れてください');
    }
    const taxrate = toRate(s.taxrate);
    if (!taxrate) {
      errs.push('消費税率は 8 か 10 です');
    }
    const day = s.day ? toDay(s.day) : DEFAULT_DAY;
    if (!day) {
      errs.push('価格の開始日「' + s.day + '」を日付として読めません');
    }
    if (jan) {
      if (!janOk(jan)) {
        errs.push('JANコード「' + jan + '」の桁数か検査数字が違います');
      } else if ((nJ.get(jan) ?? 0) > 1) {
        errs.push('JANコードが、シートの中に 2 回以上あります');
      } else if (m.jans.has(jan)) {
        errs.push('JANコード ' + jan + ' は ' + m.jans.get(jan) + ' が使っています');
      }
    }
    if (m.groups.has(code)) {
      warns.push('品番 ' + code + '（' + m.groups.get(code) + '）は登録済み。商品だけを足します');
    }
    errs.push(...gerrs.get(code) ?? []);
    return {
      row: s.row, code, gcode, gtext: s.gtext, size: half(s.size) || null, color: half(s.color) || null, unit: s.unit, jan, autoJan: !jan,
      send: send || null, koguchi, max, weight, lot, vgcode: half(s.vgcode) || null,
      teika: teika ?? 0, dojo: dojo ?? 0, hojin: hojin ?? 0, fc: fc ?? 0, cost: cost ?? 0, genka: genka ?? 0,
      currency: cur || 'JPY', taxrate: taxrate ?? '10', day: day ?? DEFAULT_DAY, exists,
      errs: exists ? [] : errs,
      warns: exists ? ['登録済み。取り込みません' + (m.goods.get(gcode) != code ? '（今の品番は ' + m.goods.get(gcode) + '）' : '')] : warns
    };
  });
  return { rows, groups: [...groups.values()] };
}

/**
 * 単価マスタの値。tanka1 通販定価（税込）・2 道場・3 代理店・7 FC・8 中村道場（法人と同じ）。
 * 5 代理店-5%・6 JKJO事務局と、使っていない 4・9 は 0（2026-12-19 決定）
 */
export function newTanka(r: NewRow) {
  return {
    tanka1: yen(r.teika * (100 + Number(r.taxrate)) / 100), tanka2: yen(r.dojo), tanka3: yen(r.hojin), tanka4: 0, tanka5: 0,
    tanka6: 0, tanka7: yen(r.fc), tanka8: yen(r.hojin), tanka9: 0, cost: r.cost, genka: r.genka, taxrate: r.taxrate, currency: r.currency
  };
}
