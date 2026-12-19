import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import gql from 'graphql-tag';
import { Apollo } from 'apollo-angular';
import { UserService } from './../services/user.service';

/** 集計の条件。文字の項目は空なら全体 */
export interface RankCond {
  kind: string; from: string; to: string; tori: string; dai: string; chu: string;
  category: string; subcat: string; dantai: string; tcode: string; gcode: string;
  /** 通常の商品だけ（送料・手数料・値引を除く） */
  normal: boolean;
}
/** 商品 1 つの合計（返品はプラスの数） */
export interface RankGoods { gcode: string; gtext: string; suu: number; rsuu: number; money: number; rmoney: number }

const num = (v: unknown): number => Number(v ?? 0) || 0;

/** 商品別順位表の読み出し。集計は DB の関数 fgoodsrank（db/20261222_goodsrank.sql） */
@Injectable({
  providedIn: 'root'
})
export class RepgrankService {
  private usrsrv = inject(UserService);
  private apollo = inject(Apollo);

  async read(c: RankCond): Promise<RankGoods[]> {
    await this.usrsrv.compidReady;
    const where: Record<string, unknown> = {};
    if (c.normal) {
      where['gkbn'] = { _eq: '0' };
    }
    (['category', 'subcat', 'dantai', 'tcode'] as const).filter(k => c[k]).forEach(k => where[k] = { _eq: c[k] });
    if (c.gcode) {
      where['gcode'] = c.gcode.includes('*') ? { _like: c.gcode.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '%') } : { _eq: c.gcode };
    }
    const Get = gql`
      query goodsrank($id: smallint!, $kind: String!, $from: date!, $to: date!, $tori: String!, $dai: String!, $chu: String!, $w: tgoodsrank_bool_exp!) {
        fgoodsrank(args: {p_id: $id, p_kind: $kind, p_from: $from, p_to: $to, p_tori: $tori, p_dai: $dai, p_chu: $chu}, where: $w) {
          gcode gtext suu rsuu money rmoney
        }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ fgoodsrank: RankGoods[] }>({
      query: Get, fetchPolicy: 'no-cache',
      variables: { id: this.usrsrv.compid, kind: c.kind, from: c.from, to: c.to, tori: c.tori, dai: c.dai, chu: c.chu, w: where }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('集計の結果がありません');
    }
    return res.data.fgoodsrank.map(r => ({
      gcode: r.gcode, gtext: r.gtext ?? '', suu: num(r.suu), rsuu: num(r.rsuu), money: num(r.money), rmoney: num(r.rmoney)
    }));
  }
}
