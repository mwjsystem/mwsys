import { Injectable, inject } from '@angular/core';
import { UserService } from './user.service';
import { MembsService } from './../mstmember/membs.service';
import { BunruiService } from './bunrui.service';
import { StockService } from './stock.service';
import { Subject, Observable, firstValueFrom } from 'rxjs';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';

export class Trans {
  sday!: String | null;
  ttype!: String;
  denno!: number | null;
  line!: number | null;
  biko!: String | null;
  tcode!: String | null;
  yday!: String | null;
  aitec!: number | null;
  aiten!: String | null;
  insuu!: number | null;
  ousuu!: number | null;
  zaisu!: number | null;
  yotei!: number | null;
  wait!: number | null;
  srtdy!: String;
  constructor(init?: Partial<Trans>) {
    Object.assign(this, init);
  }
}

/**
 * get_trans クエリ（GetTran）の結果行。
 * 各フィールドの型は、Trans への代入内容（従来 any だった行データの使われ方）から読み取ったもの。
 */
interface TransStaff { tcode: string }
interface TransMember { sei: string; mei: string | null }
interface ShukkaRow { sday: string | null; yday: string; denno: number; line: number; mbikou: string | null; suu: number; trjyuden: TransStaff & { mcode: number; msmember: TransMember } }
interface SiireRow { inday: string; denno: number; line: number; mbiko: string | null; suu: number; trsiiden: TransStaff & { vcode: number; msvendor: { adrname: string } } }
interface MovinRow { denno: number; line: number; mbiko: string | null; suu: number; trmovsub: TransStaff & { day: string; outcode: number; msstoreout: { name: string } } }
interface MovoutRow { denno: number; line: number; mbiko: string | null; suu: number; trmovsub: TransStaff & { day: string; incode: number; msstorein: { name: string } } }
interface TenkaiRow extends TransStaff { day: string; denno: number; line: number; memo: string | null; suu: number }
interface HikatRow { sday: string | null; spec: string; spdet: string | null; mbikou: string | null; denno: number; line: number; suu: number; trjyuden: TransStaff & { yday: string; mcode: number; msmember: TransMember } }
interface HatznRow extends TransStaff { denno: number; line: number; mbikou: string | null; yday: string; vcode: number; adrname: string; hatzn: number; nymat: number }
interface TransQueryResult {
  shukka: ShukkaRow[]; siire: SiireRow[]; movin: MovinRow[]; movout: MovoutRow[];
  tenmoto: TenkaiRow[]; tensaki: TenkaiRow[]; hikat: HikatRow[]; hatzn: HatznRow[];
}
@Injectable({
  providedIn: 'root'
})
export class TransService {
  usrsrv = inject(UserService);
  memsrv = inject(MembsService);
  bunsrv = inject(BunruiService);
  stcsrv = inject(StockService);
  private apollo = inject(Apollo);

  public tbldata: Trans[] = [];
  public flg: number = 1;
  //コンポーネント間通信用
  subject = new Subject<boolean>();
  observe = this.subject.asObservable();

  async getTrans(gcd: string, scd: string, day: Date): Promise<Trans[]> {
	const lcday:Date = new Date(day.getTime());
    console.log('getTrans bef',lcday,day);
	const lcyago = this.usrsrv.getLastYear(lcday);
    console.log('getTrans mid',lcday,day);
	const lcmago = this.usrsrv.getLastMonth(day);
    console.log('getTrans aft',lcday,day,lcmago);
    let lcprms1: Promise<Trans[]> = new Promise(resolve => {
      this.stcsrv.getStocktrn(gcd, scd, lcmago).then(e => {
        // console.log(e);
        let trans: Trans[] = [];
        const tran: Trans = {
          sday: this.usrsrv.formatDate(lcmago),
          ttype: '前残',
          denno: null,
          line: null,
          biko: null,
          tcode: null,
          yday: null,
          aitec: null,
          aiten: null,
          insuu: e,
          ousuu: null,
          zaisu: e,
          yotei: null,
          wait: null,
          srtdy: this.usrsrv.formatDate(lcmago),
        };
        trans.push(tran);
        return resolve(trans);
      })
    })
    const GetTran = gql`
    query get_trans($id: smallint!, $gcd: String!, $scd: String!, $day: date!, $today: date!, $lyday: date!) {
      shukka:vjmeizai(where: {id: {_eq: $id}, gcode: {_eq: $gcd},sday: {_gt: $day,_lte: $today}, scode: {_eq: $scd},trjyuden: {skbn: {_neq: "1"},del: {_eq: false}}}) {
        sday
        denno
        line
        spec
        spdet
        mbikou
        suu
        trjyuden{
          tcode
          mcode
          msmember {
            sei
            mei
          }
        }
      } 
      siire:trsiimei(where: {id: {_eq: $id}, gcode: {_eq: $gcd},inday: {_gt: $day,_lte: $today}, scode: {_eq: $scd}}) {
        inday
        denno
        line
        spec
        mbiko: mmemo
        suu
        trsiiden{
          tcode
          vcode
          msvendor {
            adrname
          }
        }
      } 
      movin:trmovden(where: {id: {_eq: $id}, gcode: {_eq: $gcd},trmovsub:{day: {_gt: $day,_lte: $today}, incode: {_eq: $scd}}}) {
        denno
        line
        mbiko: memo
        suu
        trmovsub {
          day
          outcode
          tcode
          msstoreout{
            name
          }
        }
      }  
      movout:trmovden(where: {id: {_eq: $id}, gcode: {_eq: $gcd},trmovsub:{day: {_gt: $day,_lte: $today}, outcode: {_eq: $scd}}}) {
        denno
        line
        mbiko: memo
        suu
        trmovsub {
          day
          incode
          tcode
          msstorein{
            name
          }
        }
      }
      tenmoto:trtenden(where: {id: {_eq: $id}, gcode: {_eq: $gcd},day: {_gt: $day,_lte: $today}, scode: {_eq: $scd}, kubun: {_eq: 1}}) {
        day
        denno
        line
        memo
        suu
        tcode
      } 
      tensaki:trtenden(where: {id: {_eq: $id}, gcode: {_eq: $gcd},cday: {_gt: $day,_lte: $today}, scode: {_eq: $scd}, kubun: {_eq: 0}}) {
        day: cday
        denno
        line
        memo
        suu
        tcode
      } 
      hikat:vjmeizai(where: {id: {_eq: $id}, 
                             gcode: {_eq: $gcd}, 
                             scode: {_eq: $scd},
                             trjyuden: {skbn: {_neq: "1"},del: {_eq: false}},
                              _or:[{sday:{_gt:$today}}, 
                                   {sday:{_is_null:true}}
                                  ]
                              }) {
        sday
        denno
        line
        spec
        spdet
        mbikou
        suu
        trjyuden{
          tcode
          mcode
          yday
          msmember {
            sei
            mei
          }
        }
      } 
      hatzn:vnymat(where: {id: {_eq: $id}, gcode: {_eq: $gcd}, hatzn: {_gt: 0},day: {_gt: $lyday }}) {
        denno
        line
        mbikou: mmemo
        yday
        ydaykbn
        hatzn
        tcode
        vcode
        adrname
        nymat
      }                   
    }`;
    let lcprms2: Promise<Trans[]> = new Promise(resolve => {
      this.apollo.watchQuery<TransQueryResult>({
        query: GetTran,
        variables: {
          id: this.usrsrv.compid,
          gcd: gcd,
          scd: scd,
          day: lcmago,
          today: new Date(),
		  lyday: lcyago
        },
      })
        .valueChanges
        .subscribe((res) => {
          const data = res.data;
          // Apollo（v4）はエラーを結果の error で返す（data は無い）。黙って待ち続けないよう、出して空で返す
          if (res.error) {
            console.log('error query get_trans', res.error);
            return resolve([]);
          }
          if (!data) {
            return;
          }
          const rows = data as TransQueryResult;
          let trans: Trans[] = [];
          rows.shukka.forEach(e => {
            let lcsrtdy = e.sday ?? e.yday;
            const tran: Trans = {
              sday: e.sday,
              ttype: '出荷',
              denno: e.denno,
              line: e.line,
              biko: e.mbikou,
              tcode: e.trjyuden.tcode,
              yday: null,
              aitec: e.trjyuden.mcode,
              aiten: e.trjyuden.msmember.sei + (e.trjyuden.msmember.mei ?? ""),
              insuu: null,
              ousuu: e.suu,
              zaisu: null,
              yotei: null,
              wait: null,
              srtdy: lcsrtdy
            };
            trans.push(tran);
          });
          rows.siire.forEach(e => {
            const tran: Trans = {
              sday: e.inday,
              ttype: '仕入',
              denno: e.denno,
              line: e.line,
              biko: e.mbiko,
              tcode: e.trsiiden.tcode,
              yday: null,
              aitec: e.trsiiden.vcode,
              aiten: e.trsiiden.msvendor.adrname,
              insuu: e.suu,
              ousuu: null,
              zaisu: null,
              yotei: null,
              wait: null,
              srtdy: e.inday
            };
            trans.push(tran);
          });
          rows.movin.forEach(e => {
            const tran: Trans = {
              sday: e.trmovsub.day,
              ttype: '移動入庫',
              denno: e.denno,
              line: e.line,
              biko: e.mbiko,
              tcode: e.trmovsub.tcode,
              yday: null,
              aitec: e.trmovsub.outcode,
              aiten: e.trmovsub.msstoreout.name,
              insuu: e.suu,
              ousuu: null,
              zaisu: null,
              yotei: null,
              wait: null,
              srtdy: e.trmovsub.day
            };
            trans.push(tran);
          });
          rows.movout.forEach(e => {
            const tran: Trans = {
              sday: e.trmovsub.day,
              ttype: '移動出庫',
              denno: e.denno,
              line: e.line,
              biko: e.mbiko,
              tcode: e.trmovsub.tcode,
              yday: null,
              aitec: e.trmovsub.incode,
              aiten: e.trmovsub.msstorein.name,
              insuu: null,
              ousuu: e.suu,
              zaisu: null,
              yotei: null,
              wait: null,
              srtdy: e.trmovsub.day
            };
            trans.push(tran);
          });
          rows.tenmoto.forEach(e => {
            const tran: Trans = {
              sday: e.day,
              ttype: '展開元',
              denno: e.denno,
              line: e.line,
              biko: e.memo,
              tcode: e.tcode,
              yday: null,
              aitec: null,
              aiten: null,
              insuu: null,
              ousuu: e.suu,
              zaisu: null,
              yotei: null,
              wait: null,
              srtdy: e.day
            };
            trans.push(tran);
          });
          // 展開先（入庫）は展開完了日（cday。クエリで day という名前にしている）に在庫へ入る
          rows.tensaki.forEach(e => {
            const tran: Trans = {
              sday: e.day,
              ttype: '展開先',
              denno: e.denno,
              line: e.line,
              biko: e.memo,
              tcode: e.tcode,
              yday: null,
              aitec: null,
              aiten: null,
              insuu: e.suu,
              ousuu: null,
              zaisu: null,
              yotei: null,
              wait: null,
              srtdy: e.day
            };
            trans.push(tran);
          });
          // console.log(data);
          rows.hikat.forEach(e => {
            // console.log(e.sday);
            let lcsrtdy = e.sday ?? e.trjyuden.yday;
            let lcbiko;
            if (e.spec == "8") {
              lcbiko = e.spdet;
            } else {
              lcbiko = e.mbikou;
            }
            const tran: Trans = {
              sday: e.sday,
              // 在庫の動きとしては「受注残」と呼ぶ（区分マスタの名前は受注伝票側で使うので変えない）。
              // 明細区分がマスタに無い（空など）ときも受注残とする
              ttype: this.bunsrv.getName(e.spec, 'jmeikbn').replace(/^(在庫引当)?$/, '受注残'),
              denno: e.denno,
              line: e.line,
              biko: lcbiko,
              tcode: e.trjyuden.tcode,
              yday: e.trjyuden.yday,
              aitec: e.trjyuden.mcode,
              aiten: e.trjyuden.msmember.sei + (e.trjyuden.msmember.mei ?? ""),
              insuu: null,
              ousuu: e.suu,
              zaisu: null,
              yotei: null,
              wait: null,
              srtdy: lcsrtdy
            };
            trans.push(tran);
          });
          rows.hatzn.forEach(e => {
            // console.log(e.sday);
            const tran: Trans = {
              sday: null,
              ttype: '入荷予定',
              denno: e.denno,
              line: e.line,
              biko: e.mbikou,
              tcode: e.tcode,
              yday: e.yday,
              aitec: e.vcode,
              aiten: e.adrname,
              insuu: null,
              ousuu: null,
              zaisu: null,
              yotei: e.hatzn,
              wait: e.nymat,
              srtdy: e.yday
            };
            trans.push(tran);
          });
          return resolve(trans);
        }, (error) => {
          console.log('error query get_trans', error);
        });
    })
    // 在庫調整伝票（破棄。trchoden）。別に問い合わせ、失敗しても履歴の表示は止めない
    // （数量は減らした数。原因不明で増やしたときは負の数）
    const GetCho = gql`
      query get_trans_cho($id: smallint!, $gcd: String!, $scd: String!, $day: date!, $today: date!) {
        trchoden(where: {id: {_eq: $id}, gcode: {_eq: $gcd}, day: {_gt: $day, _lte: $today}, scode: {_eq: $scd}}) {
          day denno line memo suu chokbn tcode
        }
      }`;
    const lcprms3: Promise<Trans[]> = firstValueFrom(this.apollo.query<{ trchoden: { day: string; denno: number; line: number; memo: string | null; suu: number; chokbn: string | null; tcode: string }[] }>({
      query: GetCho, fetchPolicy: 'network-only',
      variables: { id: this.usrsrv.compid, gcd, scd, day: lcmago, today: new Date() }
    })).then(res => (res.data?.trchoden ?? []).map(e => {
      const n = Number(e.suu ?? 0);
      return {
        sday: e.day, ttype: n < 0 ? '調整増' : '破棄', denno: e.denno, line: e.line,
        biko: [e.chokbn ? this.bunsrv.getName(e.chokbn, 'hakikbn') : '', e.memo ?? ''].filter(s => s).join(' '),
        tcode: e.tcode, yday: null, aitec: null, aiten: null,
        insuu: n < 0 ? -n : null, ousuu: n > 0 ? n : null, zaisu: null, yotei: null, wait: null, srtdy: e.day
      } as Trans;
    })).catch(e => {
      console.log('error query get_trans_cho', e);
      return [];
    });
    // 発注外入荷伝票（trhgnden）。別に問い合わせ、失敗しても履歴の表示は止めない
    const GetHgn = gql`
      query get_trans_hgn($id: smallint!, $gcd: String!, $scd: String!, $day: date!, $today: date!) {
        trhgnden(where: {id: {_eq: $id}, gcode: {_eq: $gcd}, day: {_gt: $day, _lte: $today}, scode: {_eq: $scd}}) {
          day denno line memo suu tcode
        }
      }`;
    const lcprms4: Promise<Trans[]> = firstValueFrom(this.apollo.query<{ trhgnden: { day: string; denno: number; line: number; memo: string | null; suu: number; tcode: string }[] }>({
      query: GetHgn, fetchPolicy: 'network-only',
      variables: { id: this.usrsrv.compid, gcd, scd, day: lcmago, today: new Date() }
    })).then(res => (res.data?.trhgnden ?? []).map(e => ({
      sday: e.day, ttype: '発注外入荷', denno: e.denno, line: e.line, biko: e.memo ?? '',
      tcode: e.tcode, yday: null, aitec: null, aiten: null,
      insuu: Number(e.suu ?? 0), ousuu: null, zaisu: null, yotei: null, wait: null, srtdy: e.day
    } as Trans))).catch(e => {
      console.log('error query get_trans_hgn', e);
      return [];
    });
    return new Promise(resolve => {
      Promise.all([lcprms1, lcprms2, lcprms3, lcprms4]).then(result => {
        let trans: Trans[] = [];
        result.forEach(element => {
          // console.log('Promise.all',element);
          trans = trans.concat(element);
        });
        return resolve(this.sortTblData(trans));
        // console.log('Promise.all',this.sortTblData(trans));
      })
    })
  }

  sortTblData(tbldata: Trans[]): Trans[] {
    // return new Promise( resolve => {
    tbldata.sort(function (a: Trans | null, b: Trans | null) {
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      if (a.srtdy > b.srtdy) {
        return 1;
      } else {
        return -1;
      }
    })
    let wGenz: number = 0;
    for (let i = 0; i < tbldata.length; i++) {
      if (tbldata[i].sday != null) {
        wGenz += (tbldata[i].insuu ?? 0) - (tbldata[i].ousuu ?? 0);
        tbldata[i].zaisu = wGenz;
      }
    }
    if (this.flg == -1) {
      tbldata.sort(function (a: Trans | null, b: Trans | null) {
        if (a == null && b == null) return 0;
        if (a == null) return 1;
        if (b == null) return -1;
        if (a.srtdy < b.srtdy) {
          return 1;
        } else {
          return -1;
        }
      })
    }
    return tbldata;
    // return resolve(tbldata);
    // })
  }
}