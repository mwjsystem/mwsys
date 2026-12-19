import { Injectable, inject } from '@angular/core';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';
import { firstValueFrom } from 'rxjs';
import { UserService } from './user.service';
import { AMAZON_MCODE, isAmazon } from './../share/amazon';

/** get_okuri クエリの結果行（Hokuri の ordering は、クエリ上のフィールド名が order） */
interface HokuriRow extends Omit<mwI.Hokuri, 'ordering'> { order: string }
interface HokuriResult { mshokuri: HokuriRow[] }
interface HaisouResult { mshaisou: mwI.Haisou[] }
interface HktimeResult { mshktime: mwI.Hktime[] }
/** 採番（update_trnumber ミューテーション）の結果 */
interface TrnumberResult { update_trnumber: { returning: { type?: string; curnum: number; minnum: number; maxnum: number }[] } }
@Injectable({
  providedIn: 'root'
})
export class OkuriService {
  private usrsrv = inject(UserService);
  private apollo = inject(Apollo);


  hokuri: mwI.Hokuri[] = [];
  haisou: mwI.Haisou[] = [];
  hktime: mwI.Hktime[] = [];

  getHokuri(): void {
    // 画面を直接開いたときは会社IDがまだ無いので、決まってから読む（getHaisou・getHktime も同じ）
    if (this.usrsrv.compid == null) {
      this.usrsrv.compidReady.then(() => this.getHokuri());
      return;
    }
    const GetMast = gql`
    query get_okuri($id: smallint!) {
      mshokuri(where: {id: {_eq: $id}},order_by: {order: asc}) {
        code
        name
        htype
        binshu
        mtchaku
        daibiki
        scode
        csvimp
        cuscode
        order 
        hscode
        onmin
        onmax
      }
    }`;
    this.apollo.watchQuery<HokuriResult>({
      query: GetMast,
      variables: {
        id: this.usrsrv.compid
      },
    })
      .valueChanges
      .subscribe(({ data }) => {
         if (!data) {
           return;
         }
         // 配送方法マスタの画面で保存したあとの読み直しでも重ならないように、入れ直す
         this.hokuri.splice(0);
		 (data as HokuriResult).mshokuri.forEach(element => {
            this.hokuri.push({ code: element.code, 
			                   name: element.code + ' ' + element.name,
							   htype: element.htype,
							   binshu: element.binshu,	
							   mtchaku: element.mtchaku,	
							   daibiki: element.daibiki,	
							   scode: element.scode,	
							   csvimp: element.csvimp,	
							   cuscode: element.cuscode,	
							   ordering: element.order,	
							   hscode: element.hscode,	
							   onmin: element.onmin,	
							   onmax: element.onmax
							});	
            });							
      }, (error) => {
        console.log('error query get_hokuri', error);
      });
  }

  getHaisou(): void {
    if (this.usrsrv.compid == null) {
      this.usrsrv.compidReady.then(() => this.getHaisou());
      return;
    }
    const GetMast = gql`
      query get_haisou($id: smallint!) {
        mshaisou(where: {id: {_eq: $id}}) {
          code
          name
          url
          numbering
        }
      }`;
    this.apollo.watchQuery<HaisouResult>({
      query: GetMast,
      variables: {
        id: this.usrsrv.compid
      },
    })
      .valueChanges
      .subscribe(({ data }) => {
        this.haisou = data ? (data as HaisouResult).mshaisou : [];
      }, (error) => {
        console.log('error query get_haisou', error);
      });
  }

  getHktime(): void {
    if (this.usrsrv.compid == null) {
      this.usrsrv.compidReady.then(() => this.getHktime());
      return;
    }
    const GetMast = gql`
    query get_hktime($id: smallint!){
      mshktime(where: {id: {_eq: $id}}) {
        hscode
        code
        name
        bunrui  
      }
    }`;
    this.apollo.watchQuery<HktimeResult>({
      query: GetMast,
      variables: {
        id: this.usrsrv.compid
      },
    })
      .valueChanges
      .subscribe(({ data }) => {
        this.hktime = data ? (data as HktimeResult).mshktime : [];
      }, (error) => {
        console.log('error query get_hktime', error);
      });
  }

  getUrl(hcode: string): string {
    let ret: string = "";
    let i: number = this.hokuri.findIndex(obj => obj.code == hcode);
    if (i > -1) {
      let j: number = this.haisou.findIndex(obj => obj.code == this.hokuri[i].hscode);
      if (i > -1) {
        ret = this.haisou[j].url;
      }
    }
    return ret;
  }

  getHinfo(hcode: string) {
    let ret = { code: 0, numbering: false };
    let i: number = this.hokuri.findIndex(obj => obj.code == hcode);
    if (i > -1) {
      let j: number = this.haisou.findIndex(obj => obj.code == this.hokuri[i].hscode);
      if (j > -1) {
        ret.code = this.haisou[j].code;
        ret.numbering = this.haisou[j].numbering;
      }
    }
    return ret;
  }

  /** 代引の配送方法か（配送方法マスタの「代引」、または名前に「代」がある配送方法〈同梱代・此代シ佐・福山代など、マスタの代引が空のもの〉） */
  isDaibiki(hcode: string | null | undefined): boolean {
    const h = hcode ? this.hokuri.find(e => e.code == hcode) : undefined;
    return !!h && (!!String(h.daibiki ?? '').trim() || /代/.test(h.name ?? ''));
  }

  async setOkurino(hcode: string): Promise<string> {
    const type: string = 'sagawa_' + this.getHinfo(hcode).code;
    const okrno: number[] = await this.getNumber(type, 1);
    if (okrno.length == 1) {
      return '採番エラー';
    }
    if (okrno[0] <= okrno[2]) {
      return this.usrsrv.addCheckDigit7(okrno[0]);
    }
    // 上限を超えたら下限に戻す。戻し終わるのを待つ（待たずに次を採番すると、上限超えのままで同じ番号〈下限〉が続く）
    const UpdateCurnum = gql`
      mutation setCurnum($id: smallint!, $typ: String!, $set: bigint!) {
        update_trnumber(where: {id: {_eq: $id}, type: {_eq: $typ}}, _set: {curnum: $set}) { affected_rows }
      }`;
    const res = await firstValueFrom(this.apollo.mutate({
      mutation: UpdateCurnum, variables: { id: this.usrsrv.compid, typ: type, set: okrno[1] }
    }));
    if (res.error) {
      console.log('error mutation setCurnum', res.error);
      return '採番エラー';
    }
    return this.usrsrv.addCheckDigit7(okrno[1]);
  }

  /**
   * 送り状番号を採番する。Amazon の受注は、過去に Amazon の伝票で使った番号を飛ばして採番し直す
   * （送り状番号は一巡すると同じ番号に戻るが、Amazon は同じ番号を受け付けない。現行の set_amazon_okuno と同じ）。
   * denno は採番する伝票（自分の伝票の番号は使用済みと見なさない）
   */
  async nextOkurino(hcode: string, mcode: string | null, denno?: number | null): Promise<string> {
    let no = await this.setOkurino(hcode);
    if (this.usrsrv.compid != 1 || !isAmazon(mcode)) {
      return no;
    }
    // Amazon の伝票で使った送り状番号を一度に読む（現行と同じ。番号ごとに問い合わせると遅い）
    const Used = gql`
      query get_amzokuri($id: smallint!, $mcode: String!, $dno: Int!) {
        trjyuden(where: {id: {_eq: $id}, mcode: {_eq: $mcode}, okurino: {_is_null: false}, denno: {_neq: $dno}}) { okurino }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ trjyuden: { okurino: string }[] }>({
      query: Used, fetchPolicy: 'network-only',
      variables: { id: this.usrsrv.compid, mcode: AMAZON_MCODE, dno: denno ?? 0 }
    }));
    if (res.error || !res.data) {
      throw new Error('Amazon の使用済み送り状番号を確認できませんでした');
    }
    const used = new Set(res.data.trjyuden.map(e => (e.okurino ?? '').trim()));
    const tried = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      if (no == '採番エラー' || !used.has(no)) {
        return no;
      }
      if (tried.has(no)) {
        throw new Error('送り状番号 ' + no + ' に戻りました。採番の範囲の番号がすべて Amazon で使用済みです');
      }
      tried.add(no);
      no = await this.setOkurino(hcode);
    }
    throw new Error('Amazon で使っていない送り状番号が見つかりません（' + [...tried][0] + ' から ' + no + ' まで使用済み）');
  }

  async getNumber(type: string, inc: number): Promise<number[]> {
    const UpdateNumber = gql`
      mutation getNextnum($id: smallint!, $typ: String!, $inc: bigint!) {
        update_trnumber(where: {id: {_eq: $id}, type: {_eq: $typ}}, _inc: {curnum: $inc}) {
          returning {
            curnum
            minnum
            maxnum
          }
        }
      }`;
    // let observable:Observable<number> = new Observable<number>(observer => {
    return new Promise(resolve => {
      this.apollo.mutate<TrnumberResult>({
        mutation: UpdateNumber,
        variables: {
          id: this.usrsrv.compid,
          typ: type,
          inc: inc
        },
      }).subscribe(({ data }) => {
        const row = (data as TrnumberResult).update_trnumber.returning[0];
        return resolve([row.curnum, row.minnum, row.maxnum]);
        // observer.next(data.update_trnumber.returning[0].curnum);
        // observer.complete();
      }, (error) => {
        // this.toastr.error('採番エラー','採番タイプ' + type + 'の採番ができませんでした',
        //                     {closeButton: true,disableTimeOut: true,tapToDismiss: false});
        console.log('error mutation getNextnum', error);
        return resolve([0]);
      });
    });
  }

}