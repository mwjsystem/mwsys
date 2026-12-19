import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import gql from 'graphql-tag';
import { Apollo } from 'apollo-angular';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
import { StaffService } from './../services/staff.service';
import { FileCol, FileDef } from './repfile-defs';

/** 条件に入れた値（単独は from だけ使う） */
export interface FileCond { key: string; mode: number; from: string; to: string }
type Rec = Record<string, unknown>;
type Cell = string | number | null;
/** 1 行の元になるデータ（受注は d 伝票・l 明細・m 受注先・n 納品先、発注は h 伝票・b 明細） */
interface RowSrc { d: Rec; l: Rec; h: Rec; b: Rec; m?: Rec; n?: Rec; madrs?: Rec; nadrs?: Rec; sadrs?: Rec; ret: boolean }

const NOT_DEL = { _or: [{ del: { _is_null: true } }, { del: { _eq: false } }] };
const DAYS = ['uday', 'yday', 'day', 'sday'];
const DEN_FIELDS = 'denno denku day yday sday uday mcode scde ncode nadr tcode tcode1 pcode daibunrui chubunrui torikbn dmemo nmemo omemo cusden okurino'
  + ' total taxtotal syoukei souryou nebiki gtotalzn tesuzn soryozn nebikizn utax uttotal httotal';
const LINE_FIELDS = 'line gcode gtext suu tanka money mmemo genka mtax tinmoney tintanka toutmoney touttanka taxmoney';
/** 1 回に読む伝票の数 */
const PAGE = 500;
/** 1 回に読む顧客の数 */
const MPAGE = 300;

const str = (v: unknown): string => v == null ? '' : String(v).trim();
/** コードの大小（現行と同じく、桁をそろえて比べる。7340 < 401868） */
const padCode = (s: string): string => s.padStart(16, ' ');

/** ファイル出力（現行の通販Pro の「ファイル出力」の置き換え）の読み出しと CSV 作り */
@Injectable({
  providedIn: 'root'
})
export class RepfileService {
  private usrsrv = inject(UserService);
  private bunsrv = inject(BunruiService);
  private stfsrv = inject(StaffService);
  private apollo = inject(Apollo);

  private async query<T>(query: ReturnType<typeof gql>, variables: Rec): Promise<T> {
    const res = await firstValueFrom(this.apollo.query<T>({ query, variables, fetchPolicy: 'network-only' }));
    if (res.error) {
      throw res.error;
    }
    return res.data as T;
  }

  /** 条件に合うデータを読んで、CSV の行（見出しを除く）を作る。prog には読んだ伝票の数を渡す */
  async rows(def: FileDef, conds: FileCond[], prog: (n: number) => void): Promise<Cell[][]> {
    await Promise.all([this.usrsrv.compidReady, this.bunsrv.qryBunrui(), this.stfsrv.getStaff()]);
    const src = def.kind == 'hat' ? await this.hatSrc(conds) : await this.jyuSrc(def, conds, prog);
    const sorts = def.cols.filter(c => c[3]).sort((a, b) => a[3]! - b[3]!);
    const sjis = await this.sjisKey();
    const keyed = src.map(s => ({ s, k: sorts.map(c => this.sortKey(c, this.value(s, c[1]), sjis)) }));
    keyed.sort((a, b) => {
      for (let i = 0; i < sorts.length; i++) {
        const x = a.k[i];
        const y = b.k[i];
        if (x !== y) {
          return x == null ? 1 : y == null ? -1 : x < y ? -1 : 1;
        }
      }
      return 0; // 同じときは伝票番号・行番号の順（読んだ順）
    });
    return keyed.map(({ s }) => def.cols.map(c => this.cell(s, c)));
  }

  /** 並べ替えの鍵。空は最後、数は数の順、コードは桁をそろえて、文字は Shift_JIS の順（現行と同じ） */
  private sortKey(c: FileCol, v: Cell, sjis: (s: string) => string): string | number | null {
    if (v == null || v === '') {
      return null;
    }
    if (typeof v == 'number') {
      return v;
    }
    return /^d\.(mcode|ncode|tcode1)$/.test(c[1]) ? padCode(v) : sjis(v);
  }

  private async sjisKey(): Promise<(s: string) => string> {
    const Encoding = await this.encoding();
    const cache = new Map<string, string>();
    return s => {
      let k = cache.get(s);
      if (k == null) {
        k = Encoding.codeToString(Encoding.convert(Encoding.stringToCode(s), { to: 'SJIS', from: 'UNICODE' }));
        cache.set(s, k);
      }
      return k;
    };
  }

  private async encoding() {
    const mod = await import('encoding-japanese');
    return (mod as unknown as { default?: typeof mod }).default ?? mod;
  }

  // ---------------------------------------------------------------------
  // 受注

  private async jyuSrc(def: FileDef, conds: FileCond[], prog: (n: number) => void): Promise<RowSrc[]> {
    const id = this.usrsrv.compid;
    const keys = def.cols.map(c => c[1]);
    const byLine = keys.some(k => /^-?l\./.test(k) || k == 'gname');
    const dw: Rec[] = [{ id: { _eq: id } }, NOT_DEL];
    const lw: Rec[] = [NOT_DEL];
    const after: ((d: Rec) => boolean)[] = [];
    for (const c of conds) {
      const from = c.from.trim();
      const to = c.mode == 1 ? c.to.trim() : from;
      if (!from && !to) {
        continue;
      }
      if (c.key == 'gcode') {
        lw.push({ gcode: this.gcodeWhere(from, to, c.mode) });
      } else if (c.key == 'category') {
        lw.push({ msgood: { msggroup: { category: { _eq: from } } } });
      } else if (c.key == 'dantai') {
        lw.push({ msgood: { dantai: this.range(from, to, c.mode) } });
      } else if (c.key == 'mdai') {
        dw.push({ msmember: { daibunrui: { _eq: from } } });
      } else if (DAYS.includes(c.key)) {
        dw.push({ [c.key]: this.range(from, to, c.mode) });
      } else {
        const col = ({ dai: 'daibunrui', chu: 'chubunrui' } as Record<string, string>)[c.key] ?? c.key;
        if (c.mode != 1) {
          dw.push({ [col]: { _eq: from } });
        } else {
          // 桁数が同じなら DB でも絞る。どちらのときも、読んだあとに桁をそろえて比べる
          if (from.length == to.length) {
            dw.push({ [col]: { _gte: from, _lte: to } });
          }
          after.push(d => {
            const v = str(d[col]);
            return v != '' && (!from || padCode(v) >= padCode(from)) && (!to || padCode(v) <= padCode(to));
          });
        }
      }
    }
    if (lw.length > 1) {
      dw.push({ trjyumeis: { _and: lw } });
    }
    const Get = gql`
      query file_jyuden($w: trjyuden_bool_exp!, $lw: trjyumei_bool_exp!, $n: Int!) {
        trjyuden(where: $w, order_by: {denno: asc}, limit: $n) {
          ${DEN_FIELDS}
          ${byLine ? `trjyumeis(where: $lw, order_by: {line: asc}) { ${LINE_FIELDS} msgood { gtext } }` : 'trjyumeis(where: $lw, limit: 1) { line }'}
        }
      }`;
    const dens: (Rec & { trjyumeis: Rec[] })[] = [];
    let last = -1;
    let read = 0;
    for (; ;) {
      const q = await this.query<{ trjyuden: (Rec & { trjyumeis: Rec[] })[] }>(Get, { w: { _and: [...dw, { denno: { _gt: last } }] }, lw: { _and: lw }, n: PAGE });
      dens.push(...q.trjyuden.filter(d => after.every(f => f(d))));
      read += q.trjyuden.length;
      prog(read);
      if (q.trjyuden.length < PAGE) {
        break;
      }
      last = Number(q.trjyuden[q.trjyuden.length - 1]['denno']);
    }
    const needM = keys.some(k => /^(m\.|mname|mdainame|mchuname|mtname1|nname)/.test(k));
    const needA = keys.some(k => /^(madrs|nadrs|sadrs)\./.test(k));
    const mems = needM || needA ? await this.members(dens, needA) : { m: new Map<string, Rec>(), a: new Map<string, Rec>() };
    const ret: RowSrc[] = [];
    for (const d of dens) {
      const base = {
        d, h: {}, b: {}, ret: Number(d['denku']) == 2, m: mems.m.get(str(d['mcode'])), n: mems.m.get(str(d['ncode'])),
        madrs: this.mcodeAdr(d, mems.a), sadrs: mems.a.get(str(d['scde']) + '/0'), nadrs: mems.a.get(str(d['ncode']) + '/' + Number(d['nadr'] ?? 0))
      };
      if (byLine) {
        d.trjyumeis.forEach(l => ret.push({ ...base, l }));
      } else {
        ret.push({ ...base, l: {} });
      }
    }
    return ret;
  }

  /** 受注先の住所。勤務先（枝番 1）へ送る伝票は勤務先、それ以外（自宅・別納品）は自宅（2025 年 8 月の 442 で、現行と同じことを確かめた） */
  private mcodeAdr(d: Rec, a: Map<string, Rec>): Rec | undefined {
    const m = str(d['mcode']);
    return (Number(d['nadr'] ?? 0) == 1 && str(d['ncode']) == m ? a.get(m + '/1') : undefined) ?? a.get(m + '/0');
  }

  private range(from: string, to: string, mode: number): Rec {
    return mode != 1 ? { _eq: from } : { ...(from ? { _gte: from } : {}), ...(to ? { _lte: to } : {}) };
  }

  /** 商品コードの条件。* があれば前方一致など、無ければ範囲（文字の順）・一致 */
  private gcodeWhere(from: string, to: string, mode: number): Rec {
    const f = from.toUpperCase();
    const t = to.toUpperCase();
    return f.includes('*') ? { _like: f.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '%') } : this.range(f, t, mode);
  }

  /** 顧客（受注先・納品先）と住所 */
  private async members(dens: Rec[], adr: boolean): Promise<{ m: Map<string, Rec>; a: Map<string, Rec> }> {
    const id = this.usrsrv.compid;
    const m = new Map<string, Rec>();
    const a = new Map<string, Rec>();
    const codes = [...new Set(dens.flatMap(d => [str(d['mcode']), str(d['ncode']), str(d['scde'])]).filter(e => e))];
    const GetM = gql`
      query file_members($id: smallint!, $mcodes: [String!]!) {
        msmember(where: {id: {_eq: $id}, mcode: {_in: $mcodes}}) { mcode sei mei daibunrui chubunrui tcode1 }
      }`;
    const GetA = gql`
      query file_madrs($id: smallint!, $mcodes: [String!]!, $edas: [Int!]!) {
        msmadr(where: {id: {_eq: $id}, mcode: {_in: $mcodes}, eda: {_in: $edas}}) { mcode eda zip region local street extend extend2 tel adrname nmemo }
      }`;
    // 別納先の枝番は、その顧客の伝票で使うものだけ読む
    const edas = new Map<string, Set<number>>();
    dens.forEach(d => {
      const k = str(d['ncode']);
      edas.set(k, (edas.get(k) ?? new Set()).add(Number(d['nadr'] ?? 0)));
    });
    for (let i = 0; i < codes.length; i += MPAGE) {
      const mcodes = codes.slice(i, i + MPAGE);
      const es = [...new Set([0, ...mcodes.flatMap(c => [...(edas.get(c) ?? [])])])];
      const [qm, qa] = await Promise.all([
        this.query<{ msmember: Rec[] }>(GetM, { id, mcodes }),
        adr ? this.query<{ msmadr: Rec[] }>(GetA, { id, mcodes, edas: es }) : Promise.resolve({ msmadr: [] as Rec[] })
      ]);
      qm.msmember.forEach(e => m.set(str(e['mcode']), e));
      qa.msmadr.forEach(e => {
        const adr4 = str(e['extend']) + str(e['extend2']);
        a.set(str(e['mcode']) + '/' + Number(e['eda']), {
          ...e, adr1: str(e['region']), adr2: str(e['local']), adr3: str(e['street']), adr4, adr: str(e['region']) + str(e['local']) + str(e['street']) + adr4
        });
      });
    }
    return { m, a };
  }

  // ---------------------------------------------------------------------
  // 発注

  private async hatSrc(conds: FileCond[]): Promise<RowSrc[]> {
    const c = conds.find(e => e.key == 'hdenno');
    const from = Number(c?.from || 0);
    const to = c?.mode == 1 ? Number(c.to || c.from || 0) : from;
    if (!from) {
      throw new Error('発注伝票番号を入れてください');
    }
    const Get = gql`
      query file_hatden($w: trhatden_bool_exp!) {
        trhatden(where: $w, order_by: {denno: asc}) {
          denno day vcode msvendor { adrname }
          trhatmeis(order_by: {line: asc}) { line gcode gtext suu yday ydaykbn mmemo msgood { gtext unit hgcode } }
        }
      }`;
    const q = await this.query<{ trhatden: (Rec & { trhatmeis: Rec[] })[] }>(Get, { w: { id: { _eq: this.usrsrv.compid }, denno: { _gte: from, _lte: to } } });
    return q.trhatden.flatMap(h => h.trhatmeis.map(b => ({ d: {}, l: {}, h, b, ret: false })));
  }

  // ---------------------------------------------------------------------
  // 値

  private full(m?: Rec): string {
    return m ? [str(m['sei']), str(m['mei'])].filter(e => e).join('　') : '';
  }

  private staff(code: unknown): string {
    const c = str(code);
    return c ? this.stfsrv.tcds.find(e => str(e.value) == c)?.viewval ?? '' : '';
  }

  private bunrui(code: unknown, kubun: string): string {
    const c = str(code);
    return c ? (this.bunsrv.kbn[kubun] ?? []).find(e => str(e.value) == c)?.viewval ?? '' : '';
  }

  /** 項目の値。頭の - は、返品のときにマイナスにする */
  private value(s: RowSrc, key0: string): Cell {
    const neg = key0.startsWith('-');
    const key = neg ? key0.slice(1) : key0;
    const v = this.value0(s, key);
    return neg && s.ret && v != null && v !== '' ? -Number(v) : v;
  }

  private value0(s: RowSrc, key: string): Cell {
    switch (key) {
      case 'blank': return null;
      case 'denkuname': return ['受注', '追加'][Number(s.d['denku'] ?? 0)] ?? '返品';
      case 'nadrname': return ['自宅', '勤務先'][Number(s.d['nadr'] ?? 0)] ?? '別納';
      case 'torikbn': return s.d['torikbn'] ? 1 : 0;
      case 'tyousei': return Number(s.d['total'] ?? 0) - Number(s.d['syoukei'] ?? 0);
      case 'gname': return str((s.l['msgood'] as Rec | null)?.['gtext'] ?? s.l['gtext']);
      case 'mname': return this.full(s.m);
      case 'nname': return this.full(s.n);
      case 'tname': return this.staff(s.d['tcode']);
      case 'tname1': return this.staff(s.d['tcode1']);
      case 'mtname1': return this.staff(s.m?.['tcode1']);
      case 'dainame': return this.bunrui(s.d['daibunrui'], 'daibunrui');
      case 'chuname': return this.bunrui(s.d['chubunrui'], 'chubunrui');
      case 'mdainame': return this.bunrui(s.m?.['daibunrui'], 'daibunrui');
      case 'mchuname': return this.bunrui(s.m?.['chubunrui'], 'chubunrui');
      case 'pname': return this.bunrui(s.d['pcode'], 'pcode');
      case 'hgname': return str((s.b['msgood'] as Rec | null)?.['gtext'] ?? s.b['gtext']);
      case 'unit': case 'hgcode': return str((s.b['msgood'] as Rec | null)?.[key]);
      case 'vname': return str((s.h['msvendor'] as Rec | null)?.['adrname']);
      case 'ydayname': return str(s.b['ydaykbn']) == '0' ? '確定' : '未確定';
    }
    const i = key.indexOf('.');
    const o = (s as unknown as Record<string, Rec | undefined>)[key.slice(0, i)];
    const v = o?.[key.slice(i + 1)];
    return v == null ? null : typeof v == 'number' ? v : str(v);
  }

  /** CSV に出す値（書式を当てたもの） */
  private cell(s: RowSrc, c: FileCol): Cell {
    const [, key, type, , fmt] = c;
    if (key == 'const') {
      return fmt ?? '';
    }
    const v = this.value(s, key);
    if (/\.(day|yday|sday|uday)$/.test(key)) {
      const ymd = str(v).slice(0, 10);
      if (!ymd) {
        return type == 0 ? null : '';
      }
      return fmt && fmt.includes('/') ? ymd.replace(/-/g, '/') : type == 0 ? Number(ymd.replace(/-/g, '')) : ymd.replace(/-/g, '');
    }
    if (fmt?.startsWith('=@')) {
      return '=' + Number(v ?? 0) + fmt.replace(/^=@+/, '');
    }
    return type == 0 ? (v == null || v === '' ? null : Number(v)) : str(v);
  }

  /** CSV（カンマ区切り。文字は "" で囲む。Shift_JIS・CRLF。現行と同じ）。Shift_JIS に無い字は ? になるので、その字も返す */
  async csv(def: FileDef, rows: Cell[][]): Promise<{ blob: Blob; lost: string[] }> {
    const q = (v: string): string => '"' + v.replace(/\r?\n/g, ' ').replace(/"/g, '""') + '"';
    const line = (r: Cell[]): string => r.map((v, i) => v == null ? (def.cols[i][2] == 0 ? '' : '""') : typeof v == 'number' ? String(v) : q(v)).join(',');
    const text = [def.cols.map(c => q(c[0])).join(','), ...rows.map(line)].join('\r\n') + '\r\n';
    const Encoding = await this.encoding();
    const lost = [...new Set(text)].filter(ch => ch > '~' && Encoding.codeToString(Encoding.convert(Encoding.stringToCode(ch), { to: 'SJIS', from: 'UNICODE' })) == '?');
    const codes = Encoding.convert(Encoding.stringToCode(text), { to: 'SJIS', from: 'UNICODE' });
    return { blob: new Blob([new Uint8Array(codes)], { type: 'text/csv' }), lost };
  }
}
