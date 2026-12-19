import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import gql from 'graphql-tag';
import { Apollo } from 'apollo-angular';
import { UserService } from './user.service';
import { BunruiService } from './bunrui.service';
import { MisyuService } from './../frmnyukin/misyu.service';

/** 出荷対象区分（分類マスタ kubun = 'skbn'）の売上出荷。受注伝票画面の新規の初期値と同じ */
export const SKBN_URIAGE = '0';

/** 入金予定日を決める顧客の設定（締請求か・締め日・入金サイト・入金日） */
export interface NdayMember { torikbn: boolean | null; sime?: number | null; site?: string | null; inday?: number | null }

/** 受注取込（おちゃのこ・Amazon・楽天）で受注伝票に入れる初期値 */
@Injectable({
  providedIn: 'root'
})
export class JyuDefaultService {
  private usrsrv = inject(UserService);
  private apollo = inject(Apollo);
  private bunsrv = inject(BunruiService);
  private misrv = inject(MisyuService);
  private buntypes?: Promise<string[]>;

  /** 出荷予定日の初期値: 今日の翌稼働日（土日・休日マスタの日を飛ばす。受注伝票画面の新規と同じ） */
  yday(): string {
    return this.usrsrv.formatDate(this.usrsrv.getNextday(new Date()));
  }

  /**
   * 入金予定日。売上日（= 出荷日）から、都度の伝票は 1 か月後（土日・休日なら翌稼働日。受注伝票の画面と同じ）、
   * 締請求の伝票は顧客の締め日・入金サイト・入金日で出す（未入金管理の請求伝票と同じ）。締め日が無ければ空
   */
  async nday(uday: string, m: NdayMember): Promise<string | null> {
    const [y, mo, d] = uday.split('-').map(Number);
    if (!m.torikbn) {
      return this.usrsrv.formatDate(this.usrsrv.getNextMonth(new Date(y, mo - 1, d)));
    }
    const sime = Number(m.sime) || 0;
    if (sime <= 0) {
      return null;
    }
    await this.bunsrv.qryBunrui();
    const close = (month: number) => new Date(y, month, Math.min(sime, new Date(y, month + 1, 0).getDate()));
    const c = close(mo - 1);
    const sday = this.usrsrv.formatDate(d <= c.getDate() ? c : close(mo));
    return this.misrv.dueOfInvoice(sday, { mcode: '', sei: null, mei: null, kana: null, site: m.site, inday: m.inday });
  }

  /** 納品書タイプの番号を、納品書タイプマスタのコードの書き方（'01' か '1' か）に合わせる。マスタに無ければエラー */
  async buntype(no: number): Promise<string> {
    if (!this.buntypes) {
      const Get = gql`
        query get_jyudef_buntype($id: smallint!) {
          msbuntype(where: {id: {_eq: $id}}) { code }
        }`;
      this.buntypes = firstValueFrom(this.apollo.query<{ msbuntype: { code: string }[] }>({
        query: Get, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid }
      })).then(res => {
        if (res.error || !res.data) {
          throw new Error('納品書タイプを読めませんでした');
        }
        return res.data.msbuntype.map(e => e.code);
      });
      this.buntypes.catch(() => this.buntypes = undefined);
    }
    const code = (await this.buntypes).find(c => Number(c) == no);
    if (code == null) {
      throw new Error('納品書タイプ ' + no + ' がマスタにありません');
    }
    return code;
  }
}
