import { Injectable, inject } from "@angular/core";
import { Router } from "@angular/router";
import { FormArray, ValidationErrors, FormGroup } from "@angular/forms";
import { AuthService, User } from "@auth0/auth0-angular";
import { Apollo } from "apollo-angular";
import { AbstractControl } from "@angular/forms";
import { Observable, Subject } from "rxjs";
import gql from "graphql-tag";
import { ToastrService } from "@damjantonkli/ngx-toastr";
import { environment } from './../../environments/environment';

/** ログアウトした印（sessionStorage）。Auth0 から戻ってきたとき main.ts がログイン画面に切り替える */
export const LOGGED_OUT_KEY = 'mwsys_logged_out';

export class TmStmp {
  created_at!: Date | string;
  created_by!: string;
  updated_at!: Date | string;
  updated_by!: string;
  constructor(init?: Partial<TmStmp>) {
    Object.assign(this, init);
  }
}
export class System {
  name!: string;
  subname!: string;
  maxmcd!: string;
  maxdno!: number;
  urischema!: string;
  imgurl!: string;
  currate!: number;
  mtax!: string;
  tnk1txt!: number;
  tnk2txt!: number;
  tnk3txt!: number;
  tnk4txt!: number;
  tnk5txt!: number;
  tnk6txt!: number;
  tnk7txt!: number;
  tnk8txt!: number;
  tnk9txt!: number;
  constructor(init?: Partial<System>) {
    Object.assign(this, init);
  }
}

interface SystemResult { mssystem: System[] }
interface StaffResult { msstaff: mwI.Staff[] }
interface CurnumResult { update_trnumber: { returning: { curnum: number }[] } }
interface TbldefResult { vtbldef: mwI.Tbldef[] }
interface HolidayResult { msholiday: { holiday: string | number | Date }[] }
@Injectable({
  providedIn: "root",
})
export class UserService {
  auth = inject(AuthService);
  private apollo = inject(Apollo);
  private toastr = inject(ToastrService);
  private router = inject(Router);

  userInfo: User = {};
  compid!: number;
  staff!: mwI.Staff;
  private staffResolve!: (staff: mwI.Staff) => void;
  /** ログインユーザーの担当者（staff）の読み込みが終わると解決する */
  readonly staffReady: Promise<mwI.Staff> = new Promise(resolve => (this.staffResolve = resolve));
  private compidResolve!: (id: number) => void;
  /**
   * 会社ID（compid）が決まると解決する（ログインした人の情報を読んだとき）。
   * 画面を直接開いた・読み直したときは、各画面の constructor の時点ではまだ compid が無いので、
   * 会社で絞るマスタ（分類・担当者など）はこれを待ってから読む
   */
  readonly compidReady: Promise<number> = new Promise(resolve => (this.compidResolve = resolve));
  tmstmp: TmStmp = new TmStmp();
  system: System = new System();
  tbldef: mwI.Tbldef[] = [];
  subject = new Subject<boolean>();
  observe = this.subject.asObservable();
  manurl: string =
    "https://mwj001-my.sharepoint.com/:x:/g/personal/asago00_mwj001_onmicrosoft_com/EdJVQxKeKFRCr0sV1ebScewBQX6bPjCc8acDLL5VzwsIJQ?e=5HEIZ5";
  holidays: String[] = [];
  holidayFltr = (d: Date | null): boolean => {
    const day = (d || new Date()).getDay();
    // Prevent Saturday and Sunday from being selected.
    const ret = !this.holidays.includes(this.formatDate(d));
    return day !== 0 && day !== 6 && ret;
  };

  constructor() {
    const GetMast = gql`
      query get_system($id: smallint!) {
        mssystem(where: { id: { _eq: $id } }) {
          name
          subname
          maxmcd
          maxdno
          urischema
          imgurl
          currate
          mtax
          tnk1txt
          tnk2txt
          tnk3txt
          tnk4txt
          tnk5txt
          tnk6txt
          tnk7txt
          tnk8txt
          tnk9txt
        }
      }
    `;

    this.auth.user$.subscribe((user) => {
      if (user == null) {
        // 未ログイン（またはトークン再取得中で一時的にnull）。AuthGuardがログイン画面へ誘導するので、ここでは何もしない。
        return;
      }
      this.userInfo = user;
      // console.log('usersrv1', this.userInfo, this.compid);
      this.compid = this.userInfo["https://userids"][0];
      this.compidResolve(this.compid);
      console.log('usersrv2', this.userInfo, this.compid);
      this.apollo
        .watchQuery<SystemResult>({
          query: GetMast,
          variables: {
            id: this.compid,
          },
        })
        .valueChanges.subscribe(
          ({ data }) => {
            this.system = data ? (data as SystemResult).mssystem[0] : this.system;
			console.log('UserService constructor',data);
          },
          (error) => {
            console.log("error query get_system", error);
          }
        );

      // const color: string = localStorage.getItem(
        // this.userInfo["nickname"] + "MWSYS_COLOR"
      // );
     
      // if (color !== null) {
        // var links = document.getElementsByTagName("link");
        // for (var i = 0; i < links.length; i++) {
          // var link = links[i];
          // if (link.id == "themeAsset") {
            // link.href =
              // "https://unpkg.com/@angular/material/prebuilt-themes/" +
              // color +
              // ".css";
          // }
        // }
      // }
      this.getHolidays();
      this.getStaff(this.userInfo["email"]).then((result) => {
        this.staff = result;
        this.staffResolve(result);
      });
    });
    this.getTbldef();
  }

  logout(): void {
    // Auth0 からトップ（/）に戻ってくると、ログイン必須のためすぐ Auth0 へ飛び、
    // Google のログインが残っていると自動でログインし直して、画面を読み直しただけに見えていた。
    // 戻ってきたらログイン画面（/login）を出すように、印を残す（main.ts で見る）
    sessionStorage.setItem(LOGGED_OUT_KEY, '1');
    this.auth.logout(
      {
        clientId: environment.AUTH0_CLIENT_ID,
        logoutParams: {
          returnTo: document.location.origin,
		  federated: false,
          localOnly: false
        }
      }
    );
  }

  async getStaff(mail: string | undefined): Promise<mwI.Staff> {
    const GetMast = gql`
      query get_staff($id: smallint!, $mail: String!) {
        msstaff(where: { id: { _eq: $id }, mail: { _eq: $mail } }) {
          code
          sei
          mei
          scode
        }
      }
    `;
    return new Promise((resolve) => {
      this.apollo
        .watchQuery<StaffResult>({
          query: GetMast,
          variables: {
            id: this.compid,
            mail: mail,
          },
        })
        .valueChanges.subscribe(
          ({ data }) => {
            if (!data) {
              return; // 読み込み中（データ未着）の通知は無視し、データが届いてから解決する
            }
            return resolve((data as StaffResult).msstaff[0] ?? this.staff);
          },
          (error) => {
            console.log("error query get_staff", error);
            return resolve(this.staff);
          }
        );
    });
  }
  async getNumber(type: string, inc: number, dno?: number): Promise<number> {
    const UpdateNumber = gql`
      mutation getNextnum($id: smallint!, $typ: String!, $inc: bigint!) {
        update_trnumber(
          where: { id: { _eq: $id }, type: { _eq: $typ } }
          _inc: { curnum: $inc }
        ) {
          returning {
            curnum
          }
        }
      }
    `;
    // let observable:Observable<number> = new Observable<number>(observer => {
    return new Promise((resolve) => {
      if (dno != null && dno > 0) {
        return resolve(dno);
      } else {
        this.apollo
          .mutate<CurnumResult>({
            mutation: UpdateNumber,
            variables: {
              id: this.compid,
              typ: type,
              inc: inc,
            },
          })
          .subscribe(
            ({ data }) => {
              return resolve((data as CurnumResult).update_trnumber.returning[0].curnum);
              // observer.next(data.update_trnumber.returning[0].curnum);
              // observer.complete();
            },
            (error) => {
              this.toastr.error(
                "採番エラー",
                "番号種別" + type + "の採番ができませんでした",
                { closeButton: true, disableTimeOut: true, tapToDismiss: false }
              );
              console.log("error mutation getNextnum", error);
              return resolve(0);
              // observer.next(-1);
              // observer.complete();
            }
          );
      }
    });
    // return observable;
  }

  addCheckDigit(jan: number): number {
    let janstr = jan.toString();
    let evenNum = 0,
      oddNum = 0;
    for (var i = 0; i < janstr.length - 1; i++) {
      if (i % 2 == 0) {
        // 「奇数」かどうか（0から始まるため、iの偶数と奇数が逆）
        oddNum += parseInt(janstr[i]);
      } else {
        evenNum += parseInt(janstr[i]) * 3;
      }
    }
    let sumNum = oddNum + evenNum;
    let chkNum = sumNum % 10 === 0 ? 0 : 10 - (sumNum % 10);
    // console.log(jan,sumNum + "_" + chkNum);
    return parseInt(janstr + chkNum.toString());
  }

  addCheckDigit7(okrno: number): string {
    const chkNum: number = okrno % 7;
    return okrno.toString() + chkNum.toString();
  }

  /** フォームの項目を取り出す。無い項目名を指定したときは、項目名を示すエラーにする */
  private formCtl(frm: AbstractControl, fld: string): AbstractControl {
    const ctl = frm.get(fld);
    if (ctl === null) {
      throw new Error('フォームに項目がありません: ' + fld);
    }
    return ctl;
  }
  /** フォームの値をそのまま返す（空文字は null）。コントロールの値は未型付け（any）のため戻り値も any */
  editFrmval(frm: AbstractControl, fld: string): any {
    let val: any;
    // console.log(fld, frm.get(fld).value);
    if (this.formCtl(frm, fld).value == "") {
      val = null;
    } else {
      val = this.formCtl(frm, fld).value;
    }
    return val;
  }
  editFrmday(frm: AbstractControl, fld: string): string | null {
    // console.log(fld, frm.get(fld).value);
    let val: string | null;
    if (this.formCtl(frm, fld).value == null) {
      val = null;
    } else {
      val = this.formatDate(this.formCtl(frm, fld).value);
    }
    return val;
  }
  editDay(frm: AbstractControl, fld: string): string {
    let val: string;
    if (this.formCtl(frm, fld).value == null) {
      val = "2000-01-01";
    } else {
      val = this.formatDate(this.formCtl(frm, fld).value);
    }
    // console.log(frm.get(fld).value,val);
    return val;
  }

  editInt(frm: AbstractControl, fld: string): string | null {
    let val: string | null;
    if (this.formCtl(frm, fld).value == null) {
      val = null;
    } else if (this.formCtl(frm, fld).value == "") {
      val = null;
    } else {
      val = this.formCtl(frm, fld).value.toString().replace(/,/g, "");
    }
    return val;
  }

  editFtel(
    frm: AbstractControl,
    fld1: string,
    fld2?: string,
    fld3?: string,
    fld4?: string
  ): string {
    let val: string = "";
    // fld2〜fld4 は省略できる（省略した項目は連結しない）
    for (const fld of [fld1, fld2, fld3, fld4]) {
      if (fld !== undefined && this.formCtl(frm, fld).value) {
        val += this.formCtl(frm, fld).value.replace(/[^0-9]/g, "");
      }
    }
    return val;
  }

  setMail(m1: string, m2: string, m3: string, m4: string, m5: string): string {
    let mail: string = "";
    if (m1 !== null) {
      mail += m1 + "/";
    }
    if (m2 !== null) {
      mail += m2 + "/";
    }
    if (m3 !== null) {
      mail += m3 + "/";
    }
    if (m4 !== null) {
      mail += m4 + "/";
    }
    if (m5 !== null) {
      mail += m5 + "/";
    }
    return (mail || "").slice(0, -1);
  }

  setTel(t1: string, t2: string, t3: string, fax: string): string {
    let tel: string = "";
    if (t1 !== null) {
      tel += t1 + "/";
    }
    if (t2 !== null) {
      tel += t2 + "/";
    }
    if (t3 !== null) {
      tel += t3 + "/";
    }
    if (fax !== null) {
      tel += fax + "/";
    }
    return (tel || "").slice(0, -1);
  }
  setTmstmp(obj: Pick<TmStmp, 'created_at' | 'created_by' | 'updated_at' | 'updated_by'>): void {
    this.tmstmp.created_at = obj.created_at;
    this.tmstmp.created_by = obj.created_by;
    this.tmstmp.updated_at = obj.updated_at;
    this.tmstmp.updated_by = obj.updated_by;
    this.subject.next(true);
    // this.subject.complete();
    // console.log(obj,this.tmstmp);
  }

  formatDate(date?: string | number | Date | null | undefined): string {
    let lcdate: Date;
    if (date != null) {
      lcdate = new Date(date);
    } else {
      lcdate = new Date();
    }
    const y = lcdate.getFullYear();
    const m = ("00" + (lcdate.getMonth() + 1)).slice(-2);
    const d = ("00" + lcdate.getDate()).slice(-2);
    return y + "-" + m + "-" + d;
  }

  toYYYYMM(date: Date) {
    const y: number = date.getFullYear();
    const m: string = ("00" + (date.getMonth() + 1)).slice(-2);
    return y + m;
  }

  formatTime(date?: string | number | Date | null): string {
    let lcdate: Date;
    if (date != null) {
      lcdate = new Date(date);
    } else {
      lcdate = new Date();
    }
    const y = lcdate.getFullYear();
    const m = ("00" + lcdate.getMonth()).slice(-2);
    const d = ("00" + lcdate.getDate()).slice(-2);
    const H = ("00" + lcdate.getHours()).slice(-2);
    const M = ("00" + lcdate.getMinutes()).slice(-2);

    return y + m + d + H + M;
  }
  convNumber(value: string | number): number {
    let ret: number;
    if (typeof value === "string") {
      const val = value
        ?.replace(/[^0-9０-９.．]/g, "")
        .replace(/[０-９．]/g, function (s) {
          return String.fromCharCode(s.charCodeAt(0) - 65248);
        }); //数字のみ抽出して半角に変換
      ret = Number(val);
    } else {
      ret = value;
    }
    return ret;
  }
  convHan(value: string): string {
    // 全角を半角に(メール用)
    const val = value
      .replace(/[^a-zA-Zａ-ｚＡ-Ｚ0-9０-９＠@－-＿_．.]/g, "")
      .replace(/[０-９ａ-ｚＡ-Ｚ＠－＿．]/g, function (s) {
        return String.fromCharCode(s.charCodeAt(0) - 65248);
      });
    return val;
  }
  convTel(value: string): string {
    // 全角を半角に(数字、－のみ)
    const val = value
      .replace(/[^0-9０-９－-]/g, "")
      .replace(/[０-９－]/g, function (s) {
        return String.fromCharCode(s.charCodeAt(0) - 65248);
      });
    return val;
  }
  /**
   * 文字を全部見せるための textarea の行数（改行の数と、1 行 width 文字で折り返す分）。
   * cdkTextareaAutosize は mat-form-field の枠が伸びずに下の欄へはみ出すので、[rows] で高さを決める
   */
  textRows(value: unknown, width = 60, min = 1): number {
    const lines = String(value ?? '').split('\n');
    const rows = lines.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / width)), 0);
    return Math.max(min, rows);
  }

  convUpper(value: string): string {
    // 全角は半角にして、大文字に変換
    const val = value
      .toUpperCase()
      .replace(/[^A-ZＡ-Ｚ0-9０-９／/－-]/g, "")
      .replace(/[０-９Ａ-Ｚ／－]/g, function (s) {
        return String.fromCharCode(s.charCodeAt(0) - 65248);
      });
    return val;
  }
  convKana(value: string): string {
    const kanaMap: { [key: string]: string } = {
      ガ: "ｶﾞ",
      ギ: "ｷﾞ",
      グ: "ｸﾞ",
      ゲ: "ｹﾞ",
      ゴ: "ｺﾞ",
      ザ: "ｻﾞ",
      ジ: "ｼﾞ",
      ズ: "ｽﾞ",
      ゼ: "ｾﾞ",
      ゾ: "ｿﾞ",
      ダ: "ﾀﾞ",
      ヂ: "ﾁﾞ",
      ヅ: "ﾂﾞ",
      デ: "ﾃﾞ",
      ド: "ﾄﾞ",
      バ: "ﾊﾞ",
      ビ: "ﾋﾞ",
      ブ: "ﾌﾞ",
      ベ: "ﾍﾞ",
      ボ: "ﾎﾞ",
      パ: "ﾊﾟ",
      ピ: "ﾋﾟ",
      プ: "ﾌﾟ",
      ペ: "ﾍﾟ",
      ポ: "ﾎﾟ",
      ヴ: "ｳﾞ",
      ヷ: "ﾜﾞ",
      ヺ: "ｦﾞ",
      ア: "ｱ",
      イ: "ｲ",
      ウ: "ｳ",
      エ: "ｴ",
      オ: "ｵ",
      カ: "ｶ",
      キ: "ｷ",
      ク: "ｸ",
      ケ: "ｹ",
      コ: "ｺ",
      サ: "ｻ",
      シ: "ｼ",
      ス: "ｽ",
      セ: "ｾ",
      ソ: "ｿ",
      タ: "ﾀ",
      チ: "ﾁ",
      ツ: "ﾂ",
      テ: "ﾃ",
      ト: "ﾄ",
      ナ: "ﾅ",
      ニ: "ﾆ",
      ヌ: "ﾇ",
      ネ: "ﾈ",
      ノ: "ﾉ",
      ハ: "ﾊ",
      ヒ: "ﾋ",
      フ: "ﾌ",
      ヘ: "ﾍ",
      ホ: "ﾎ",
      マ: "ﾏ",
      ミ: "ﾐ",
      ム: "ﾑ",
      メ: "ﾒ",
      モ: "ﾓ",
      ヤ: "ﾔ",
      ユ: "ﾕ",
      ヨ: "ﾖ",
      ラ: "ﾗ",
      リ: "ﾘ",
      ル: "ﾙ",
      レ: "ﾚ",
      ロ: "ﾛ",
      ワ: "ﾜ",
      ヲ: "ｦ",
      ン: "ﾝ",
      ァ: "ｧ",
      ィ: "ｨ",
      ゥ: "ｩ",
      ェ: "ｪ",
      ォ: "ｫ",
      ッ: "ｯ",
      ャ: "ｬ",
      ュ: "ｭ",
      ョ: "ｮ",
      "。": "｡",
      "、": "､",
      ー: "ｰ",
      "「": "｢",
      "」": "｣",
      "・": "･",
    };
    // 半角カナ、数字のみに変換
    let reg = new RegExp("(" + Object.keys(kanaMap).join("|") + ")", "g");
    const val = value
      .replace(/[^ｧ-ﾝﾞﾟ\-ァ-ンヴー0-9０-９]/g, "")
      .replace(/[０-９]/g, function (s) {
        return String.fromCharCode(s.charCodeAt(0) - 65248);
      })
      .replace(reg, function (match) {
        return kanaMap[match];
      })
      .replace(/゛/g, "ﾞ")
      .replace(/゜/g, "ﾟ");
    return val;
  }
  getColor(mode: number): string {
    let ret: string = "";
    switch (mode) {
      case 1:
        ret = "accent";
        break;
      case 2:
        ret = "warn";
        break;
      case 3:
        ret = "primary";
        break;
      default:
        ret = "basic";
    }
    return ret;
  }
  disableMtbl(form: AbstractControl) {
    (<FormArray>form.get("mtbl")).controls.forEach((control) => {
      control.disable();
      control.clearValidators();
    });
  }
  enableMtbl(form: AbstractControl) {
    (<FormArray>form.get("mtbl")).controls.forEach((control) => {
      control.enable();
      control.clearValidators();
    });
  }
  /** 画面を別のタブで開く（mode: 3 = 照会。受注伝票の 5 = 参照登録） */
  openMst(func: string, value: string, mode: string = "3") {
    const url = this.router.createUrlTree(["/" + func, mode, value]);
    // window.open(url.toString(),null,'top=100,left=100');
    window.open(url.toString());
  }
  openFrm(typ: string, dno: string | number) {
    let func: string | undefined;
    switch (true) {
      case typ == "出荷":
        func = "/frmsales";
        break;
      case /引当/.test(typ):
      case typ == "受注残":
        func = "/frmsales";
        break;
      case typ == "入荷予定":
        func = "/frmsupply";
        break;
      // case "受注返品":
      //   // color = 'slategray';
      //   break;
      // case "仕入":
      //   // color = 'mediumblue';
      //   break;
      // case "仕入返品":
      //   // color = 'navy';
      //   break;
      case typ == "展開先":
      case typ == "展開元":
        func = "/frmtenkai";
        break;
      case typ == "移動入庫":
        func = "/frmmove";
        break;
      case typ == "移動出庫":
        func = "/frmmove";
        break;
      case typ == "破棄":
      case typ == "調整増":
        func = "/frmchosei";
        break;
      case typ == "発注外入荷":
        func = "/frmhgnden";
        break;
      case typ == "棚卸":
        // 棚卸は伝票番号が無いので、単票の画面を開く
        window.open(this.router.createUrlTree(['/frmtana']).toString());
        return;
      default:
      // color = 'black';
    }
    const url = this.router.createUrlTree([func, "3", dno]);
    // window.open(url.toString(),null,'top=100,left=100');
    window.open(url.toString());
  }
  openFrmCre(frm: string, dno: number, jdkey: string) {
    const url = this.router.createUrlTree([frm, "1", dno]);
    // window.open(url.toString() + '?stkey=' + jdkey ,null,'top=100,left=100');
    window.open(url.toString() + "?stkey=" + jdkey);
  }
  openRepstc(gcd: string, scd: string) {
    const url = this.router.createUrlTree(["/repstock"], {
      queryParams: { gcode: gcd, scode: scd },
    });
    // window.open(url.toString(),null,'top=100,left=100');
    window.open(url.toString());
  }
  confirmCan(dirty: boolean): boolean {
    let ret: boolean = false;
    if (dirty) {
      const msg: string =
        "このページを離れてもよろしいですか？" +
        "\n行った変更が保存されない可能性があります。";
      ret = confirm(msg);
    } else {
      ret = true;
    }
    return ret;
  }
  canEnter(e: Event): void {
    let element = e.target as HTMLElement;
    // console.log(element,element.tagName);
    if (element.tagName !== "TEXTAREA") {
      e.preventDefault();
    }
  }
  getTbldef(): void {
    const GetMast = gql`
      query get_tbldef {
        vtbldef {
          table_name
          column_name
          description
        }
      }
    `;
    this.apollo
      .watchQuery<TbldefResult>({
        query: GetMast,
      })
      .valueChanges.subscribe(
        ({ data }) => {
          this.tbldef = data ? (data as TbldefResult).vtbldef : [];
        },
        (error) => {
          console.log("error query getVtbldef", error);
        }
      );
  }
  getColtxt(tbnm: string, colnm: string): string {
    let ret: string = "";
    let i: number = this.tbldef.findIndex(
      (obj) => obj.table_name == tbnm && obj.column_name == colnm
    );
    // console.log(tbnm+"."+colnm,i);
    if (i > -1) {
      ret = this.tbldef[i]?.description.split("/n")[0];
    }
    return ret;
  }
  getValiderr(obj: ValidationErrors | null, i?: number): string {
    let ret: string = "";
    if (obj?.required) {
      ret += "未入力です！";
    }
    if (obj?.email) {
      ret += "メールの形式が不正です！";
    }
    if (obj?.incorrect) {
      ret += "マスタ未登録です！";
    }
    if (obj?.existed) {
      ret += "マスタ登録済です！";
    }
    if (obj?.closed) {
      ret += "締め日（" + obj.closed + "）以前の日付は入力できません！";
    }
    // console.log(obj);
    if (i) {
      ret += "(明細" + i.toString() + "行目)";
    }
    return ret;
  }
  getHolidays() {
    const GetMast = gql`
      query get_msholiday($id: smallint!) {
        msholiday(where: { id: { _eq: $id } }) {
          holiday
        }
      }
    `;
    this.apollo
      .watchQuery<HolidayResult>({
        query: GetMast,
        variables: {
          id: this.compid,
        },
      })
      .valueChanges.subscribe(
        ({ data }) => {
          (data ? (data as HolidayResult).msholiday : []).forEach(element => {
            this.holidays.push(this.formatDate(new Date(element.holiday)));
          });
        },
        (error) => {
          console.log("error query holiday", error);
        }
      );
  }
  getNextday(tdy: Date) {
    let lcdate: Date = new Date(tdy);
    lcdate.setDate(lcdate.getDate() + 1);
    const day = lcdate.getDay();
    if (
      this.holidays.includes(this.formatDate(lcdate)) ||
      day == 0 ||
      day == 6
    ) {
      lcdate = this.getNextday(lcdate);
    }
    return lcdate;
  }
  getPrevday(tdy: Date) :Date {
    let lcdate: Date = new Date(tdy);
    lcdate.setDate(lcdate.getDate() - 1);
    const day = lcdate.getDay();
    if (
      this.holidays.includes(this.formatDate(lcdate)) ||
      day == 0 ||
      day == 6
    ) {
      lcdate = this.getPrevday(lcdate);
    }
    return lcdate;
  }
  getNextMonth(date: Date) :Date{
	let lcdate: Date = date;
    lcdate.setMonth(lcdate.getMonth() + 1);
    const day = lcdate.getDay();
    if (this.holidays.includes(this.formatDate(lcdate)) || day == 0 || day == 6) {
      lcdate = this.getNextday(lcdate);
    }
    return lcdate;
  }  
  getLastMonth(date: Date) {
    date.setDate(date.getDate() - 30);
    const day = date.getDay();
    if (this.holidays.includes(this.formatDate(date)) || day == 0 || day == 6) {
      date = this.getNextday(date);
    }
    return date;
  }
  getLastYear(date: Date) {
    date.setDate(date.getDate() - 365);
    const day = date.getDay();
    if (this.holidays.includes(this.formatDate(date)) || day == 0 || day == 6) {
      date = this.getNextday(date);
    }
    return date;
  }  
  toastErr(title: string | undefined, msg: string | undefined) {
    this.toastr.error(title, msg, {
      closeButton: true,
      disableTimeOut: true,
      tapToDismiss: false,
      positionClass: "toast-top-center",
    });
  }
  toastWar(msg: string | undefined) {
    this.toastr.warning(msg);
  }
  toastSuc(msg: string | undefined) {
    this.toastr.success(msg);
  }
  toastInf(msg: string | undefined) {
    this.toastr.info(msg);
  }
  /** 閉じるまで消えないお知らせ（複数行。lines は文字のまま出す） */
  toastNote(title: string, lines: string[]) {
    const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
    this.toastr.info(lines.map(esc).join('<br>'), title, {
      closeButton: true,
      disableTimeOut: true,
      tapToDismiss: false,
      enableHtml: true,
    });
  }
}
