import { Injectable, inject } from '@angular/core';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';
import { firstValueFrom } from 'rxjs';
import { UserService } from './user.service';

/** 会社（id）ごとの、今使っている GS1 事業者コード（9 桁）。457353850 は 999 まで使い切り、458282023 を 001 から順に使っている（2026-12-19 確認） */
const JAN_PREFIX: Record<number, string> = { 1: '458282023' };

/** 12 桁に検査数字を付けて 13 桁の JAN にする */
export function janWithCheck(base12: string): string {
  const sum = [...base12].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return base12 + (10 - sum % 10) % 10;
}

/** 13 桁で、検査数字が合っているか */
export function janOk(jan: string): boolean {
  return /^\d{13}$/.test(jan) && janWithCheck(jan.slice(0, 12)) == jan;
}

/** JAN の採番。番号の控え（trnumber）は実際の使用状況と合っていないので、商品マスタで使っている一番大きい番号の次から付ける */
@Injectable({
  providedIn: 'root'
})
export class JanService {
  private apollo = inject(Apollo);
  private usrsrv = inject(UserService);

  /** 新しい JAN を n 個。used: まだ保存していない（画面・ファイルの中の）JAN */
  async next(n: number, used: string[] = []): Promise<string[]> {
    if (n <= 0) {
      return [];
    }
    await this.usrsrv.compidReady;
    const pre = JAN_PREFIX[this.usrsrv.compid];
    if (!pre) {
      throw new Error('この会社の JAN の事業者コードが決まっていないので、自動で付けられません');
    }
    const Get = gql`
      query jan_used($id: smallint!, $like: String!) {
        msgoods(where: {id: {_eq: $id}, jan: {_like: $like}}) { jan }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ msgoods: { jan: string }[] }>({
      query: Get, fetchPolicy: 'no-cache', variables: { id: this.usrsrv.compid, like: pre + '%' }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('使っている JAN を読めませんでした');
    }
    const max = [...res.data.msgoods.map(e => e.jan), ...used].map(j => String(j ?? '').trim())
      .filter(j => j.startsWith(pre) && /^\d{12,13}$/.test(j)).reduce((m, j) => Math.max(m, Number(j.slice(9, 12))), 0);
    if (max + n > 999) {
      throw new Error('JAN の番号が足りません（事業者コード ' + pre + ' の残りは ' + (999 - max) + ' 個）。新しい事業者コードが要ります');
    }
    return Array.from({ length: n }, (_, i) => janWithCheck(pre + String(max + 1 + i).padStart(3, '0')));
  }
}
