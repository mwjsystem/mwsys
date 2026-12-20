import { Injectable, inject } from '@angular/core';
import { Subject, Observable, firstValueFrom } from 'rxjs';
import { UserService } from './../services/user.service';
import { ZAIKO_ZERO } from './../services/jyustock.service';
import { delLogLines, delLogRow } from './../share/opelog/del-log';

/** 操作ログ（tropelog）の作業区分（msbunrui kubun = extype）: 仕入伝票。DB のトリガー（db/20261119_siire.sql）と同じ値 */
export const EXTYPE_SIIRE = '4';

/** 在庫（trzaiko）の入荷数（hnyu）の増減 1 件 */
export interface SiiZaiko { scode: string; gcode: string; day: string; hnyu: number }

/** 発注伝票のヘッダ（一括登録） */
export interface HatHead { denno: number; day: string; vcode: string; scode: string; tcode: string | null; currency: string | null }

/** 発注残のある発注明細（vhatzn。hatzn = 発注残） */
export interface OpenLine {
  denno: number; line: number; gcode: string; gtext: string | null; suu: number; hatzn: number; genka: number; money: number | null;
  taxrate: string | null; mtax: string | null; spec: string | null; mmemo: string | null; yday: string | null; ydaykbn: string | null;
  inday: string | null; jdenno: number | null; unit: string | null;
}
/** 仕入伝票にする発注伝票 1 枚（recv = 入荷する数） */
export interface SiireGroup { head: HatHead; lines: (OpenLine & { recv: number })[] }

import gql from 'graphql-tag';
import { Apollo } from 'apollo-angular';

/** 保存時に仕入明細（trsiimei）へ渡す値。inday は日付文字列（未入力は null） */
export type SiimeiInput = Pick<mwI.Siimei, 'line' | 'inday' | 'gcode' | 'suu' | 'genka' | 'money' | 'taxrate' | 'mmemo' | 'spec' | 'hdenno' | 'hline' | 'mtax'> & {
  id: number;
  denno: number;
  /** 倉庫（伝票の倉庫と同じ。DB では空を許さない列。以前は入れていなくて、仕入伝票の登録・変更の保存が失敗した） */
  scode: string | null;
};
/** 保存時に仕入伝票（trsiiden）の更新へ渡す値。inday は日付文字列 */
export type SiidenSet = Pick<mwI.Siiden, 'vcode' | 'scode' | 'tcode' | 'dmemo' | 'gtotal' | 'tax' | 'total' | 'updated_by' | 'currency'> & {
  inday: string | null;
  updated_at: Date;
};

/** 新規登録時に仕入伝票（trsiiden）へ渡す値 */
export type SiidenNew = SiidenSet & { id: number; denno: number; created_at: Date; created_by: string };

/** get_siiden クエリの結果 */
interface SiidenResult { trsiiden_by_pk: mwI.Trsiiden | null }
/** upd_siiden ミューテーションの結果 */
export interface UpdSiidenResult { update_trsiiden: mwI.AffectedRows; delete_trsiimei: mwI.AffectedRows; insert_trsiimei: mwI.AffectedRows }
/** ins_siiden ミューテーションの結果 */
export interface InsSiidenResult { insert_trsiiden: mwI.AffectedRows; insert_trsiimei: mwI.AffectedRows }
@Injectable({
  providedIn: 'root'
})
export class SiimeiService {
  usrsrv = inject(UserService);
  private apollo = inject(Apollo);

  public siimei = new Array<mwI.Siimei>();; //読込時にfrmsiire⇒smeitblコンポーネントへ渡すときのみ使用
  public subject = new Subject<boolean>();
  public observe = this.subject.asObservable();
  private GetTran = gql`
    query get_siiden($dno: Int!, $id: smallint!) {
      trsiiden_by_pk(denno: $dno, id: $id) {
        vcode
        inday
        scode
        tcode
        gtotal
        total
        dmemo
        created_at
        created_by
        updated_at
        updated_by
        currency
        trsiimeis {
          line
          inday
          gcode
          suu
          genka
          money
          taxrate
          mmemo
          spec
          mtax
          tsuu
          hdenno
          hline
          msgood {
            gtext
            unit
          }
        }
      }
    }`;
  qrySiiden(denno: number): Observable<mwI.Trsiiden | null> {
    let observable: Observable<mwI.Trsiiden | null> = new Observable<mwI.Trsiiden | null>(observer => {
      this.apollo.watchQuery<SiidenResult>({
        query: this.GetTran,
        variables: {
          id: this.usrsrv.compid,
          dno: denno
        },
      })
        .valueChanges
        .subscribe(({ data }) => {
          if (!data) {
            return;
          }
          observer.next((data as SiidenResult).trsiiden_by_pk);
        }, (error) => {
          // return reject(error);
          observer.error(error);
        });
    });
    return observable;
  }
  convHatmei(hdenno: number, hatmei: mwI.Trhatden['vhatzns']) {
    this.siimei = new Array<mwI.Siimei>();
    hatmei.forEach((e) => {
      // console.log(e);
      if (e.hatzn > 0) {
        this.siimei.push({
          line: e.line,
          gcode: e.gcode,
          suu: e.hatzn,
          genka: e.genka,
          money: e.money,
          taxrate: e.taxrate,
          mmemo: e.mmemo,
          spec: e.spec,
          hdenno: hdenno,
          hline: e.line,
          inday: '',
          mtax: e.mtax,
          msgood: {
            gtext: e.gtext,
            unit: e.msgood.unit
          }
          // currency:''
        });
      }
    });
  }

  /** 変更保存。伝票・明細・在庫の入荷数（zaiko: 読込時の分の取り消し＋今の分）を 1 トランザクションで書く */
  async updSiiden(denno: number, siiden: SiidenSet, siimei: SiimeiInput[], zaiko: SiiZaiko[] = []): Promise<UpdSiidenResult> {
    const { zinit, zinc } = this.zaikoRows(zaiko);
    const UpdateTran = gql`
      mutation upd_siiden($id: smallint!, $hdno: Int!,$_set: trsiiden_set_input!,$obj:[trsiimei_insert_input!]!,
        $zinit: [trzaiko_insert_input!]!, $zinc: [trzaiko_updates!]!) {
        update_trsiiden(where: {id: {_eq:$id},denno: {_eq:$hdno}}, _set: $_set)  {
          affected_rows
        }
        delete_trsiimei(where: {id: {_eq:$id},denno: {_eq:$hdno}}) {
          affected_rows
        }
        insert_trsiimei(objects: $obj) {
          affected_rows
        }
        insert_trzaiko(objects: $zinit, on_conflict: {constraint: trzaiko_pkey, update_columns: []}) { affected_rows }
        update_trzaiko_many(updates: $zinc) { affected_rows }
      }`;
    const res = await firstValueFrom(this.apollo.mutate<UpdSiidenResult>({
      mutation: UpdateTran,
      variables: { id: this.usrsrv.compid, hdno: denno, _set: siiden, obj: siimei, zinit, zinc }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('保存の結果がありません');
    }
    return res.data as UpdSiidenResult;
  }

  /** 新規登録（複数の伝票も）。伝票・明細・在庫の入荷数（zaiko）を 1 トランザクションで書く */
  async insSiiden(siiden: SiidenNew[], siimei: SiimeiInput[], zaiko: SiiZaiko[] = []): Promise<InsSiidenResult> {
    const { zinit, zinc } = this.zaikoRows(zaiko);
    const InsertTran = gql`
      mutation ins_siiden($obj:[trsiiden_insert_input!]!,$objm:[trsiimei_insert_input!]!,
        $zinit: [trzaiko_insert_input!]!, $zinc: [trzaiko_updates!]!) {
        insert_trsiiden(objects: $obj)  {
          affected_rows
        }
        insert_trsiimei(objects: $objm)  {
          affected_rows
        }
        insert_trzaiko(objects: $zinit, on_conflict: {constraint: trzaiko_pkey, update_columns: []}) { affected_rows }
        update_trzaiko_many(updates: $zinc) { affected_rows }
      }`;
    const res = await firstValueFrom(this.apollo.mutate<InsSiidenResult>({
      mutation: InsertTran,
      variables: { obj: siiden, objm: siimei, zinit, zinc }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('登録の結果がありません');
    }
    return res.data as InsSiidenResult;
  }

  /** 仕入明細の金額（原価 × 入荷する数） */
  recvMoney(l: { genka: number; recv: number }): number {
    return Math.round(Number(l.genka) * Number(l.recv) * 100) / 100;
  }

  /** 入荷する明細の合計と消費税（外税だけ。端数は切り捨て） */
  recvTotal(lines: SiireGroup['lines']): { gtotal: number; tax: number } {
    let gtotal = 0;
    let tax = 0;
    for (const l of lines) {
      const m = this.recvMoney(l);
      gtotal += m;
      if (l.mtax == '0') {
        tax += m * Number(l.taxrate ?? 0) / 100;
      }
    }
    return { gtotal, tax: Math.floor(tax) };
  }

  /**
   * 発注伝票ごとに、insSiiden に渡す仕入伝票・明細・在庫の入荷数を作る（仕入一括登録と、ピッキング完了の自動仕入処理）。
   * first は最初の仕入伝票番号。groups の順に 1 ずつ増やす
   */
  buildSiire(first: number, groups: SiireGroup[], inday: string, tcode: (g: SiireGroup) => string, dmemo: (g: SiireGroup) => string):
    { siiden: SiidenNew[]; siimei: SiimeiInput[]; zaiko: SiiZaiko[]; made: { denno: number; hdenno: number }[] } {
    const now = new Date();
    const by = this.usrsrv.staff?.code ?? '';
    const id = this.usrsrv.compid;
    const siiden: SiidenNew[] = [];
    const siimei: SiimeiInput[] = [];
    const zaiko: SiiZaiko[] = [];
    const made: { denno: number; hdenno: number }[] = [];
    groups.forEach((g, i) => {
      const denno = first + i;
      const t = this.recvTotal(g.lines);
      siiden.push({
        id, denno, vcode: g.head.vcode, scode: g.head.scode, tcode: tcode(g), inday, currency: g.head.currency,
        dmemo: dmemo(g), gtotal: t.gtotal, tax: t.tax, total: t.gtotal + t.tax,
        // 送料・手数料（空を許さない列。ここでは 0。必要なら仕入伝票の画面で直す）
        soryo: 0, tesuu: 0,
        created_at: now, created_by: by, updated_at: now, updated_by: by
      } as unknown as SiidenNew);
      g.lines.forEach((l, k) => siimei.push({
        id, denno, line: k + 1, inday, scode: g.head.scode, gcode: l.gcode, suu: Number(l.recv), genka: l.genka, money: this.recvMoney(l),
        taxrate: l.taxrate, mmemo: l.mmemo, spec: l.spec, hdenno: l.denno, hline: l.line, mtax: l.mtax
      } as unknown as SiimeiInput));
      zaiko.push(...this.hnyuOf(g.head.scode, inday, g.lines.map(l => ({ gcode: l.gcode, suu: Number(l.recv) }))));
      made.push({ denno, hdenno: g.head.denno });
    });
    return { siiden, siimei, zaiko, made };
  }

  /** 削除の前に読み直す（キャッシュを使わない）。入荷チェック済か（chk_at）も読む */
  async loadSiiden(denno: number): Promise<(mwI.Trsiiden & { chk_at?: string | null }) | null> {
    const res = await firstValueFrom(this.apollo.query<SiidenResult>({
      query: this.GetTran, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid, dno: denno }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('仕入伝票を読めませんでした');
    }
    const s = res.data.trsiiden_by_pk;
    if (!s) {
      return null;
    }
    const Chk = gql`query get_siichk($id: smallint!, $dno: Int!) { trsiiden_by_pk(id: $id, denno: $dno) { chk_at } }`;
    const c = await firstValueFrom(this.apollo.query<{ trsiiden_by_pk: { chk_at: string | null } | null }>({
      query: Chk, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid, dno: denno }
    }));
    return { ...s, chk_at: c.data?.trsiiden_by_pk?.chk_at ?? null };
  }

  /**
   * 削除。1 トランザクションで次を書く:
   *  ・仕入明細・仕入伝票を消す
   *  ・在庫の入荷数（trzaiko.hnyu）を戻す
   *  ・この仕入で引き当てた受注明細（在庫種別 1・在庫状態詳細「仕入n」）のうち、まだ出荷していないもの（出荷日が空か今日より後）を
   *    発注入荷待ち（在庫種別 8）に戻す（次の仕入で引き当て直す）。在庫の引当済を数える構成品（trjyumzai）の行も戻す
   *  ・操作ログに「仕入削除」を書く
   * 発注伝票の入荷済の印・状況は、呼んだあとに refreshHatden で直す（発注残が戻る）。s は削除の直前に読み直した伝票。
   * Hasura の権限（staff）: trsiiden の delete、tropelog の insert が要る
   */
  async delSiiden(denno: number, s: mwI.Trsiiden): Promise<{ unhiki: number }> {
    const id = this.usrsrv.compid;
    const lines = s.trsiimeis ?? [];
    const { zinit, zinc } = this.zaikoRows(this.hnyuOf(s.scode, s.inday as unknown as string, lines, -1));
    const log = delLogRow(id, EXTYPE_SIIRE, denno, s.vcode == null ? null : String(s.vcode), '仕入削除 仕入先=' + (s.vcode ?? '') + ' 倉庫=' + (s.scode ?? '')
      + ' 入荷日=' + String(s.inday ?? '').slice(0, 10) + ' 合計=' + (s.total ?? 0) + ' ' + delLogLines(lines), this.usrsrv.staff?.code);
    const hiki = '仕入' + denno;
    const today = this.usrsrv.formatDate(new Date());
    const zais = await this.hikiZais(hiki, today);
    const zdel = { id: { _eq: id }, _or: zais.map(z => ({ denno: { _eq: z.denno }, line: { _eq: z.line }, eda: { _eq: z.eda } })) };
    const zins = zais.map(z => ({ ...z, id, spec: '8', spdet: null }));
    const Del = gql`
      mutation del_siiden($id: smallint!, $dno: Int!, $hiki: String!, $today: date!,
        $zinit: [trzaiko_insert_input!]!, $zinc: [trzaiko_updates!]!, $log: tropelog_insert_input!,
        $zdel: trjyumzai_bool_exp!, $zins: [trjyumzai_insert_input!]!) {
        delete_trsiimei(where: {id: {_eq: $id}, denno: {_eq: $dno}}) { affected_rows }
        delete_trsiiden(where: {id: {_eq: $id}, denno: {_eq: $dno}}) { affected_rows }
        unhiki: update_trjyumei(where: {id: {_eq: $id}, spec: {_eq: "1"}, spdet: {_eq: $hiki},
          _or: [{sday: {_is_null: true}}, {sday: {_gt: $today}}]}, _set: {spec: "8", spdet: null}) { affected_rows }
        delete_trjyumzai(where: $zdel) { affected_rows }
        insert_trjyumzai(objects: $zins) { affected_rows }
        insert_trzaiko(objects: $zinit, on_conflict: {constraint: trzaiko_pkey, update_columns: []}) { affected_rows }
        update_trzaiko_many(updates: $zinc) { affected_rows }
        insert_tropelog_one(object: $log) { extype }
      }`;
    const res = await firstValueFrom(this.apollo.mutate<{ unhiki: mwI.AffectedRows }>({
      mutation: Del,
      variables: { id, dno: denno, hiki, today, zinit, zinc, log, zdel, zins }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('削除の結果がありません');
    }
    return { unhiki: res.data.unhiki.affected_rows };
  }

  /** 仕入で引き当てた、まだ出荷していない受注明細の構成品（trjyumzai）の行 */
  private async hikiZais(hiki: string, today: string): Promise<{ denno: number; line: number; eda: number; gcode: string; suu: number; genka: number | null }[]> {
    const Get = gql`
      query get_hikizai($id: smallint!, $hiki: String!, $today: date!) {
        trjyumei(where: {id: {_eq: $id}, spec: {_eq: "1"}, spdet: {_eq: $hiki}, _or: [{sday: {_is_null: true}}, {sday: {_gt: $today}}]}) {
          trjyumzais { denno line eda gcode suu genka }
        }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ trjyumei: { trjyumzais: { denno: number; line: number; eda: number; gcode: string; suu: number; genka: number | null }[] }[] }>({
      query: Get, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid, hiki, today }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('引き当てた受注明細を読めませんでした');
    }
    return res.data.trjyumei.flatMap(m => m.trjyumzais.map(z => ({ denno: z.denno, line: z.line, eda: z.eda, gcode: z.gcode, suu: z.suu, genka: z.genka })));
  }

  /** 仕入明細から在庫の入荷数（trzaiko.hnyu）の増減を作る。倉庫は仕入伝票の倉庫、日付は入荷日。sign = -1 は読み込んだときの分の取り消し */
  hnyuOf(scode: string | null, inday: string | null, lines: { gcode: string | null; suu: number | string | null }[], sign = 1): SiiZaiko[] {
    if (!scode || !inday) {
      return [];
    }
    return lines.filter(l => l.gcode && Number(l.suu)).map(l => ({ scode, gcode: String(l.gcode), day: inday.slice(0, 10), hnyu: sign * Number(l.suu) }));
  }

  private zaikoRows(list: SiiZaiko[]): { zinit: object[]; zinc: object[] } {
    const id = this.usrsrv.compid;
    const sum = new Map<string, SiiZaiko>();
    for (const z of list) {
      const k = z.scode + '\t' + z.gcode + '\t' + z.day;
      const s = sum.get(k) ?? { ...z, hnyu: 0 };
      s.hnyu += z.hnyu;
      sum.set(k, s);
    }
    const zinit: object[] = [];
    const zinc: object[] = [];
    sum.forEach(z => {
      if (z.hnyu == 0) {
        return;
      }
      zinit.push({ id, scode: z.scode, gcode: z.gcode, day: z.day, ...ZAIKO_ZERO });
      zinc.push({ where: { id: { _eq: id }, scode: { _eq: z.scode }, gcode: { _eq: z.gcode }, day: { _eq: z.day } }, _inc: { hnyu: z.hnyu } });
    });
    return { zinit, zinc };
  }

  /** 発注残のある発注明細（発注伝票番号を指定。一括登録の画面） */
  async openOrders(hdennos: number[]): Promise<{ heads: HatHead[]; lines: OpenLine[] }> {
    const Get = gql`
      query get_siiopen($id: smallint!, $d: [Int!]!) {
        trhatden(where: {id: {_eq: $id}, denno: {_in: $d}}) { denno day vcode scode tcode currency }
        vhatzn(where: {id: {_eq: $id}, denno: {_in: $d}}, order_by: [{denno: asc}, {line: asc}]) {
          denno line gcode gtext suu hatzn genka money taxrate mtax spec mmemo yday ydaykbn inday jdenno msgood { unit }
        }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ trhatden: HatHead[]; vhatzn: (Omit<OpenLine, 'unit'> & { msgood: { unit: string | null } | null })[] }>({
      query: Get, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid, d: hdennos }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('発注伝票を読めませんでした');
    }
    return {
      heads: res.data.trhatden.map(h => ({ ...h, day: String(h.day ?? '').slice(0, 10) })),
      lines: res.data.vhatzn.map(({ msgood, ...l }) => ({ ...l, unit: msgood?.unit ?? null, suu: Number(l.suu), hatzn: Number(l.hatzn), genka: Number(l.genka ?? 0) }))
    };
  }

  /**
   * 発注残のある発注伝票を探す（一括登録の画面）。仕入先・入荷予定日（この日まで）・発注日（この日から）で絞る。
   * 古い発注残（移行データ）まで出ないよう、発注日の範囲は必ず指定する
   */
  async findOpen(vcode: string, ydayTo: string, dayFrom: string): Promise<number[]> {
    const and: object[] = [{ id: { _eq: this.usrsrv.compid } }, { hatzn: { _gt: 0 } }];
    if (ydayTo) {
      and.push({ yday: { _lte: ydayTo } });
    }
    if (dayFrom) {
      and.push({ day: { _gte: dayFrom } });
    }
    const Get = gql`query find_siiopen($where: vhatzn_bool_exp!) { vhatzn(where: $where, limit: 5000) { denno } }`;
    const res = await firstValueFrom(this.apollo.query<{ vhatzn: { denno: number }[] }>({
      query: Get, fetchPolicy: 'network-only', variables: { where: { _and: and } }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('発注伝票を探せませんでした');
    }
    let dennos = [...new Set(res.data.vhatzn.map(e => e.denno))];
    if (dennos.length) {
      // 仕入先・発注日は発注伝票で確かめる
      const w: object[] = [{ id: { _eq: this.usrsrv.compid } }, { denno: { _in: dennos } }];
      if (vcode) {
        w.push({ vcode: { _eq: vcode } });
      }
      if (dayFrom) {
        w.push({ day: { _gte: dayFrom } });
      }
      const GetH = gql`query find_siiopenh($where: trhatden_bool_exp!) { trhatden(where: $where) { denno } }`;
      const h = await firstValueFrom(this.apollo.query<{ trhatden: { denno: number }[] }>({ query: GetH, variables: { where: { _and: w } } }));
      if (h.error) {
        throw h.error;
      }
      dennos = (h.data?.trhatden ?? []).map(e => e.denno);
    }
    return dennos.sort((a, b) => a - b);
  }

  /**
   * 仕入のあと、発注明細の入荷済の印（trhatmei.inday。発注残が 0 になった行に入荷日）と、発注伝票の状況（hdstatus）を直す。
   * 発注残は仕入明細から出しているので、仕入を保存したあとに読み直して決める
   */
  async refreshHatden(hdennos: number[], inday: string, getHdsta: (m: { inday: string | null; yday: string | null; ydaykbn: string }[]) => string): Promise<void> {
    const list = [...new Set(hdennos.filter(d => d > 0))];
    if (list.length == 0) {
      return;
    }
    const { lines } = await this.openOrders(list);
    const id = this.usrsrv.compid;
    const mei = lines.map(l => {
      const done = l.hatzn <= 0;
      const day = done ? (l.inday ? String(l.inday).slice(0, 10) : inday) : null;
      return { where: { id: { _eq: id }, denno: { _eq: l.denno }, line: { _eq: l.line } }, _set: { inday: day }, l: { ...l, inday: day } };
    });
    const den = list.map(d => {
      const ls = mei.filter(m => m.l.denno == d).map(m => ({ inday: m.l.inday, yday: m.l.yday, ydaykbn: String(m.l.ydaykbn ?? '') }));
      return { where: { id: { _eq: id }, denno: { _eq: d } }, _set: { hdstatus: getHdsta(ls) } };
    });
    const Upd = gql`
      mutation upd_hatrecv($mei: [trhatmei_updates!]!, $den: [trhatden_updates!]!) {
        update_trhatmei_many(updates: $mei) { affected_rows }
        update_trhatden_many(updates: $den) { affected_rows }
      }`;
    const res = await firstValueFrom(this.apollo.mutate({ mutation: Upd, variables: { mei: mei.map(({ where, _set }) => ({ where, _set })), den } }));
    if (res.error) {
      throw res.error;
    }
  }



}
