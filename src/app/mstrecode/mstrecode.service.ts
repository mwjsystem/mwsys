import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import gql from 'graphql-tag';
import { Apollo } from 'apollo-angular';
import { UserService } from './../services/user.service';

/** goods 商品 / member 顧客 / merge 顧客の統合 / vendor 仕入先 */
export type RecodeKind = 'goods' | 'member' | 'merge' | 'vendor';
/** 確認・実行の結果の 1 行。kbn: cnt 件数 / ng できない理由 / warn 注意 */
export interface RecodeRow { seq: number; kbn: string; label: string; cnt: number }

/** プログラムの中で決めて使っているコード（受注取込など）。変えると、その画面が動かなくなる */
const FIXED: Record<'goods' | 'member', Record<string, string>> = {
  member: { '404181': 'i&t の受注取込', '408223': 'Amazon の受注取込', TENKAI: '展開の加工指示' },
  goods: { MALL: '帯の受注取込', Z14: '帯の受注取込', Z05: '刺繍の受注取込', Z06: '刺繍の受注取込' }
};

/** コード付け替え。集計と書き換えは DB の関数 fcode_check / fcode_change（db/20261223_code_change.sql） */
@Injectable({
  providedIn: 'root'
})
export class MstrecodeService {
  private usrsrv = inject(UserService);
  private apollo = inject(Apollo);

  /** 今のコードが、プログラムで決めて使っているものなら、その用途 */
  fixedUse(kind: RecodeKind, from: string[]): string {
    const map = kind == 'goods' ? FIXED.goods : kind == 'vendor' ? {} : FIXED.member;
    return from.filter(c => map[c]).map(c => c + '（' + map[c] + '）').join('、');
  }

  /** 件数・できない理由・注意。何も変えない */
  async check(kind: RecodeKind, from: string[], to: string): Promise<RecodeRow[]> {
    await this.usrsrv.compidReady;
    const Get = gql`
      query code_check($id: smallint!, $kind: String!, $from: String!, $to: String!) {
        fcode_check(args: {p_id: $id, p_kind: $kind, p_from: $from, p_to: $to}) { seq kbn label cnt }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ fcode_check: RecodeRow[] }>({
      query: Get, fetchPolicy: 'no-cache', variables: { id: this.usrsrv.compid, kind, from: from.join(','), to }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('確認の結果がありません');
    }
    const rows = [...res.data.fcode_check].sort((a, b) => a.seq - b.seq);
    const use = this.fixedUse(kind, from);
    return use ? [{ seq: 0, kbn: 'ng', label: 'プログラムの中で決めて使っているコードなので、変えられません: ' + use, cnt: 0 }, ...rows] : rows;
  }

  /**
   * 付け替え・統合。1 つのトランザクションで行う（エラーなら何も変わらない）。
   * サーバー（Heroku）は 30 秒で応答を打ち切るが、DB の処理は裏で続く。そのときは、操作ログに記録が出るまで待つ（最長 10 分）。
   * 待って終わったときは undefined（件数は確認のときのもの）
   */
  async change(kind: RecodeKind, from: string[], to: string, onWait: () => void): Promise<RecodeRow[] | undefined> {
    const since = (await this.logs({}))[0] ?? 0;
    try {
      return await this.send(kind, from, to);
    } catch (e) {
      if ((e as { errors?: unknown }).errors) {
        throw e;  // DB が返したエラー。何も変わっていない
      }
      console.log('mstrecode change: 応答なし。終わるのを待つ', e);
    }
    onWait();
    for (let i = 0; i < 120; i++) {
      await new Promise(r => setTimeout(r, 5000));
      const done = await this.logs({ sequ: { _gt: since }, _and: [...from, '→' + to + '（'].map(t => ({ memo: { _like: '%' + t + '%' } })) }).catch(() => []);
      if (done.length) {
        return undefined;
      }
    }
    throw new Error('サーバーから応答がなく、終わったか分かりません。しばらくしてからもう一度「確認」を押して、今のコードがまだあるか見てください');
  }

  /** 操作ログの番号（新しい順に 1 件） */
  private async logs(cond: Record<string, unknown>): Promise<number[]> {
    const Get = gql`
      query recode_log($w: tropelog_bool_exp!) {
        tropelog(where: $w, order_by: {sequ: desc}, limit: 1) { sequ }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ tropelog: { sequ: number }[] }>({
      query: Get, fetchPolicy: 'no-cache', variables: { w: { id: { _eq: this.usrsrv.compid }, ...cond } }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('操作ログを読めません');
    }
    return res.data.tropelog.map(e => e.sequ);
  }

  private async send(kind: RecodeKind, from: string[], to: string): Promise<RecodeRow[]> {
    const Run = gql`
      mutation code_change($id: smallint!, $kind: String!, $from: String!, $to: String!, $by: String!) {
        fcode_change(args: {p_id: $id, p_kind: $kind, p_from: $from, p_to: $to, p_by: $by}) { seq kbn label cnt }
      }`;
    const res = await firstValueFrom(this.apollo.mutate<{ fcode_change: RecodeRow[] }>({
      mutation: Run, fetchPolicy: 'no-cache',
      variables: { id: this.usrsrv.compid, kind, from: from.join(','), to, by: String(this.usrsrv.staff?.code ?? '') }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('結果がありません');
    }
    return [...res.data.fcode_change].sort((a, b) => a.seq - b.seq);
  }

  /** コード → 名前（マスタに無いコードは入らない） */
  async names(kind: RecodeKind, codes: string[]): Promise<Map<string, string>> {
    const ret = new Map<string, string>();
    const list = [...new Set(codes.filter(c => c))];
    if (list.length == 0) {
      return ret;
    }
    await this.usrsrv.compidReady;
    const body = kind == 'goods' ? 'msgoods(where: {id: {_eq: $id}, gcode: {_in: $c}}) { gcode gtext }'
      : kind == 'vendor' ? 'msvendor(where: {id: {_eq: $id}, code: {_in: $c}}) { code adrname }'
        : 'msmember(where: {id: {_eq: $id}, mcode: {_in: $c}}) { mcode sei mei del }';
    type Res = {
      msgoods?: { gcode: string; gtext: string | null }[]; msvendor?: { code: string; adrname: string | null }[];
      msmember?: { mcode: string; sei: string | null; mei: string | null; del: boolean | null }[];
    };
    const res = await firstValueFrom(this.apollo.query<Res>({
      query: gql('query recode_names($id: smallint!, $c: [String!]!) { ' + body + ' }'), fetchPolicy: 'no-cache', variables: { id: this.usrsrv.compid, c: list }
    }));
    res.data?.msgoods?.forEach(e => ret.set(e.gcode, e.gtext ?? ''));
    res.data?.msvendor?.forEach(e => ret.set(e.code, e.adrname ?? ''));
    res.data?.msmember?.forEach(e => ret.set(e.mcode, [e.sei, e.mei].filter(x => x).join(' ') + (e.del ? '（削除済）' : '')));
    return ret;
  }
}
