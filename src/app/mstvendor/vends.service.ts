import { Injectable, inject } from '@angular/core';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';
import { UserService } from './../services/user.service';

/** get_vendors クエリの結果 */
interface VendorsResult { msvendor: mwI.Vendor[] }
/** 帳票のヘッダに使う仕入先の情報。見つからないときは空文字 */
export interface VendorInfo { name: string; mtax: string; currency: string; tel: string; fax: string }

@Injectable({
  providedIn: 'root'
})
export class VendsService {
  private usrsrv = inject(UserService);
  private apollo = inject(Apollo);


  vends: mwI.Vendor[] = [];

  async getVendors(): Promise<Boolean> {
    await this.usrsrv.compidReady; // 画面を直接開いた（別のタブで開いた）ときは、会社IDが決まってから読む
    const GetMast = gql`
    query get_vendors($id: smallint!) {
      msvendor(where: {id: {_eq: $id}}, order_by: {code: asc}) {
        code
        adrname
        kana
        mtax
        currency
        tel
        tel2
        tel3
        fax
        mail1
        mail2
        mail3
        mail4
        mail5
        tanto
        url
        del
        ftel
        zip
        region
        local
      }
    }`;
    return new Promise<Boolean>(resolve => {
      this.apollo.watchQuery<VendorsResult>({
        query: GetMast,
        variables: {
          id: this.usrsrv.compid
        },
      })
        .valueChanges
        .subscribe(({ data, loading }) => {
          // 読み込み中の知らせ（data なし）では終わりにしない。受注画面を開いてすぐ受発注を保存すると、
          // 仕入先が見つからず、税区分・通貨が空の発注伝票ができていた
          if (loading && !data) {
            return;
          }
          this.vends = data ? (data as VendorsResult).msvendor : [];
          resolve(true);
        }, (error) => {
          console.log('error query get_vendors', error);
        });
    });
  }

  getVcdtxt(vcd: string): string {
    const key = String(vcd ?? '').trim();
    if (!key) {
      return '';
    }
    const i: number = this.vends.findIndex(obj => String(obj.code ?? '').trim() == key);
    let vcdtxt: string = "";
    if (i > -1) {
      vcdtxt = this.vends[i].adrname;
    } else {
      vcdtxt = "";
    }
    return vcdtxt;
  }
  getVendor(vcd: string): VendorInfo {
    let vendor: VendorInfo;
    const i: number = this.vends.findIndex(obj => obj.code == vcd);
    if (i > -1) {
      vendor = {
        name: this.vends[i].adrname,
        mtax: this.vends[i].mtax,
        currency: this.vends[i].currency,
        tel: this.vends[i].tel,
        fax: this.vends[i].fax
      };
    } else {
      vendor = { name: "", mtax: "", currency: "", tel: "", fax: "" };
    }
    return vendor;
  }

}