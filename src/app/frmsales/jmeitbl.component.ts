import { Component, OnInit, ViewChildren, QueryList, ElementRef, ChangeDetectionStrategy, ChangeDetectorRef, input, viewChild, inject } from '@angular/core';
import { FormBuilder, FormGroup, FormControl, Validators, FormArray, AbstractControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatTableDataSource, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { MatDialog, MatDialogConfig } from "@angular/material/dialog";
import { GcdhelpComponent } from './../share/gcdhelp/gcdhelp.component';
import { SpdethelpComponent } from './../share/spdethelp/spdethelp.component';
import { JmzaitblComponent } from './jmzaitbl.component';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
import { StoreService } from './../services/store.service';
import { StockService, Stcbs } from './../services/stock.service';
// import { GoodsService } from './../services/goods.service';
import { MembsService } from './../mstmember/membs.service';
import { JyumeiService, TrjyumeiRow } from './jyumei.service';
import { HatmeiService, AutoOrders, NO_ORDERS, HatdenNew, HatmeiInput } from './../frmsupply/hatmei.service';
import { VendsService } from './../mstvendor/vends.service';
import { KakoService } from './../frmkako/kako.service';
import { RateService } from './../services/rate.service';
import { firstValueFrom } from 'rxjs';
import gql from 'graphql-tag';
import { Apollo } from 'apollo-angular';
import * as Query from './queries.frms';
// import { ToastrService } from 'ngx-toastr';
import { take } from 'rxjs/operators';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatLabel, MatInput, MatSuffix, MatPrefix } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatTooltip } from '@angular/material/tooltip';
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu';
import { CdkCopyToClipboard } from '@angular/cdk/clipboard';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatIcon } from '@angular/material/icon';
import { TabDirective } from '../core/directives/tabidx/tab.directive';
import { NuminputDirective } from '../core/directives/numinput.directive';
import { GridNavDirective } from '../core/directives/gridnav.directive';
import { sijiOf } from '../frmsiji/siji';
import { dropEmptyMei, setSuu1, validIgnoringEmpty } from '../share/mei-row';
import { rowCtl, objectToArray } from '../core/form-helpers';
import { DecimalPipe, PercentPipe } from '@angular/common';

/** 商品の単価キー（tanka1〜tanka9） */
type TankaKey = 'tanka1' | 'tanka2' | 'tanka3' | 'tanka4' | 'tanka5' | 'tanka6' | 'tanka7' | 'tanka8' | 'tanka9';
/** get_nymat クエリの結果（入荷予定） */
interface NymatRow { denno: number; line: number; yday: string; ydaykbn: string; suu: number; hatzn: number; nymat: number; matzn: number; mbiko: string | null }
interface NymatResult { vnymat: NymatRow[] }
/** 商品の構成品（在庫内訳）。gskbn は構成品の数量区分 */
interface GzaiRef { zcode: string; irisu: number; msgoods: { gskbn: string } }
type GoodTanka = { cost: number; currency: string; day: string; genka: number; taxrate: number } & Record<TankaKey, number>;
interface GoodRow {
  gcode: string; gtext: string; unit: string; koguchi: number | null; max: number | null; ordering: boolean;
  send: string | null; gskbn: string; hgcode: string | null;
  msggroup: { code: string; gkbn: string; vcode: string };
  msgtankas: GoodTanka[];
  msgsptnks: { sptnkbn: string; sptanka: number }[];
  msgzais: GzaiRef[];
}
/** get_good クエリの結果 */
interface GoodResult { msgoods_by_pk: GoodRow | null }
/** 在庫内訳の編集ダイアログ（JmzaitblComponent）へ渡す行、および編集後に返される行 */
interface JmzaiRow { eda: number; gcode: string; suu: number; spec: string | null; spdet: string | null; pable: number }
/** get_jyuden の明細行（サーバーの形）。商品・グループの情報が msgood として入れ子で付いてくる */
interface JyumeiRaw extends mwI.Jyumei { msgood: { msggroup: Record<string, unknown> } & Record<string, unknown> }
/** 明細の 1 行のフォーム項目名 */
type RowField = 'chk' | 'line' | 'gcode' | 'gtext' | 'suu' | 'unit' | 'tanka' | 'toutmoney' | 'tinmoney' | 'mmemo' | 'spec' | 'spdet' | 'pable' | 'genka' | 'scode' | 'sday' | 'tanka1' | 'money' | 'mtax' | 'tgenka' | 'taxmoney' | 'taxrate' | 'currency' | 'gskbn' | 'max' | 'koguchi' | 'ordering' | 'send' | 'vcode' | 'gkbn' | 'code' | 'hgcode' | 'tanano' | 'msgzais' | 'trjyumzais';
/** 親フォームのうち、この明細が参照する項目名 */
type ParentField = 'okurisuu' | 'scode';

@Component({
    selector: 'app-jmeitbl',
    templateUrl: './jmeitbl.component.html',
    styleUrls: ['./../tbl.component.scss', './jmeitbl.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatToolbar, MatButton, MatFormField, MatLabel, MatSelect, FormsModule, MatOption, MatTooltip, MatMenuTrigger, MatMenu, MatMenuItem, CdkCopyToClipboard, ReactiveFormsModule, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCheckbox, MatCellDef, MatCell, MatIconButton, MatIcon, MatInput, TabDirective, GridNavDirective, MatSuffix, NuminputDirective, MatPrefix, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow, MatPaginator, DecimalPipe, PercentPipe]
})
export class JmeitblComponent implements OnInit {
  private cdRef = inject(ChangeDetectorRef);
  private elementRef = inject(ElementRef);
  private dialog = inject(MatDialog);
  private fb = inject(FormBuilder);
  private apollo = inject(Apollo);
  usrsrv = inject(UserService);
  bunsrv = inject(BunruiService);
  strsrv = inject(StoreService);
  stcsrv = inject(StockService);
  memsrv = inject(MembsService);
  jmisrv = inject(JyumeiService);
  private hmisrv = inject(HatmeiService);
  private vensrv = inject(VendsService);
  private kakosrv = inject(KakoService);
  private ratesrv = inject(RateService);

  readonly parentForm = input.required<FormGroup>();
  readonly paginator = viewChild(MatPaginator);
  @ViewChildren('gcdInputs')
    gcdInps!: QueryList<ElementRef>;
  private el!: HTMLInputElement;
  dataSource = new MatTableDataSource();
  copyToClipboard!: string;
  navCli = navigator.clipboard;
  jmeikbn!: string;
  // jyumei: mwI.Jyumei[] = [];
  hatden: string[] = [];
  movden: string[] = [];
  mall: boolean = false;
  hidx = 20; //tabindex用ヘッダ項目数
  mcols = 4; //tabindex用明細列数
  displayedColumns!: string[];
  flgCol: boolean = false;
  setZai: Stcbs[][] = [];
  defCol = ['chk',
    'line',
    // 'line2',
    'gcode',
    'gtext',
    'suu',
    'unit',
    'rate',
    'tanka',
    'tinmoney',
    'mmemo',
    'pable',
    'scode',
    'spec',
    'spdet',
    'mtax'];
  addCol = ['genka',
    'sday',
    'tanka1',
    'toutmoney',
    'money',
    'tgenka',
    'taxmoney',
    'taxrate',
    'currency'];

  /** 明細を変えられるか（入力中で、入金済・締め日以前のロックが無い）。行の追加・削除・貼付・一括設定などのボタンを出す */
  get canEdit(): boolean {
    return this.frmArr.enabled && !this.jmisrv.meiLock;
  }

  /** 金額に関わる明細の項目（入金済・締め日以前の伝票では変えられない） */
  static readonly LOCK_COLS = ['gcode', 'suu', 'tanka', 'mtax', 'taxmoney', 'taxrate'];

  /** 入金済・締め日以前の伝票の変更で、明細の金額に関わる項目を変えられないようにする */
  lockMei(): void {
    this.frmArr.controls.forEach(g => {
      JmeitblComponent.LOCK_COLS.forEach(k => g.get(k)?.disable({ emitEvent: false }));
    });
    this.refresh();
  }

  ngOnInit(): void {
    // 為替レートを先に読んでおく（外貨の原価の商品を入れたときに待たないように）
    this.ratesrv.load().catch(() => undefined);
    this.displayedColumns = this.defCol;
    this.addRows(1);
    this.refresh();
    // console.log(this.frmArr.getRawValue()[this.getIdx(0)]);
  }

  calcTot() {
    let lcgtotalzn: number = 0;
    let lcsoryozn: number = 0;
    let lctesuzn: number = 0;
    let lcnebikizn: number = 0;
    let lctaxtotal: number = 0;
    let lctotal: number = 0;
    let lcgenka: number = 0;
    let lctot8: number = 0;
    let lctot10: number = 0;
    const arr = this.frmArr.getRawValue();
    for (let i = 0; i < arr.length; i++) {
      // console.log(arr[i]['tinmoney']);
      switch (arr[i]['gkbn']) {
        case '0':
          lcgtotalzn += arr[i]['toutmoney'];
          break;
        case '1':
          lcsoryozn += arr[i]['toutmoney'];
          break;
        case '2':
          lctesuzn += arr[i]['toutmoney'];
          break;
        case '3':
          lcnebikizn += arr[i]['toutmoney'];
          break;
      }
      switch (arr[i]['taxrate']) {
        case '8':
          lctot8 += arr[i]['tinmoney'];
          break;
        case '10':
          lctot10 += arr[i]['tinmoney'];
          break;
      }
      lctaxtotal += arr[i]['taxmoney'];;
      lcgenka += arr[i]['tgenka'];
    }
    lctotal = lcgtotalzn + lcsoryozn + lctesuzn + lcnebikizn + lctaxtotal;
    this.parentForm().patchValue({
      gtotalzn: lcgtotalzn,
      soryozn: lcsoryozn,
      tesuzn: lctesuzn,
      nebikizn: lcnebikizn,
      taxtotal: lctaxtotal,
      total: lctotal,
      genka: lcgenka,
      total8: lctot8,
      total10: lctot10
    });
    this.jmisrv.subject.next(true);
    // this.jmisrv.subject.complete();
    this.refresh();
    // console.log(this.frmArr, this.parentForm);
  }
  /** 代引手数料（Z02・Z02-2）の行か */
  private isDaibiki(gcode: string | null | undefined): boolean {
    return /^Z02(-2)?$/.test(String(gcode ?? '').trim().toUpperCase());
  }

  /**
   * 代引手数料の品番（No.14）。商品代金＋送料（税抜）が 100,000 円未満なら Z02（300 円）、以上なら Z02-2（600 円）。単価は商品マスタのもの。
   * 以前は「個口計算」ボタンのときだけ判定していて、手で Z02 を入れると金額にかかわらず Z02 のままだった
   */
  private daibikiCode(): string {
    const base = this.frmArr.getRawValue()
      .filter(r => (r.gkbn == '0' || r.gkbn == '1') && !this.isDaibiki(r.gcode))
      .reduce((s, r) => s + (Number(r.toutmoney) || 0), 0);
    return base < 100000 ? 'Z02' : 'Z02-2';
  }

  /** 代引手数料の行の品番が金額に合っていなければ切り替える（商品マスタから読み直す）。切り替えたら true */
  private switchDaibiki(i: number): boolean {
    const cur = String(this.frmArr.controls[i].value.gcode ?? '').trim().toUpperCase();
    if (!this.isDaibiki(cur)) {
      return false;
    }
    const code = this.daibikiCode();
    if (cur === code) {
      return false;
    }
    this.usrsrv.toastInf('代引手数料を ' + cur + ' から ' + code + ' に切り替えました（商品代金＋送料（税抜）' + (code === 'Z02' ? '10万円未満' : '10万円以上') + '）');
    this.updGds(i, code);
    return true;
  }

  /** 商品・送料の金額が変わったとき、代引手数料の行の品番を合わせる */
  private fixDaibiki(): void {
    this.frmArr.controls.forEach((_c, k) => this.switchDaibiki(k));
  }

  calcMei(i: number): void {
    if (this.switchDaibiki(i)) {
      return; // 品番を読み直したあとで計算される
    }
    const ctrl = this.frmArr.controls[i].value;
    // 単価・数量が空でも計算できるように 0 とみなす。税率が無い商品（単価未登録など）は 10%、税区分が無ければ顧客の税区分（無ければ外税）
    const tanka = Number(ctrl.tanka) || 0;
    const suu = Number(ctrl.suu) || 0;
    // 単価に小数があっても金額は円単位にする（通販Proと同じく切り上げ。返品などのマイナスは絶対値で切り上げ）（No.37）
    const raw = tanka * suu;
    const lcmoney: number = Math.sign(raw) * Math.ceil(Math.round(Math.abs(raw) * 1000) / 1000);
    const rate = Number(this.frmArr.getRawValue()[i]['taxrate']);
    const lctaxrate: number = (isNaN(rate) || this.frmArr.getRawValue()[i]['taxrate'] == null || this.frmArr.getRawValue()[i]['taxrate'] === '' ? 10 : rate) / 100;
    let lctaxmoney: number = 0;
    let lctoutmoney: number = 0;
    let lctinmoney: number = 0;
    let lcgenka: number = 0;
    const mtax = this.frmArr.getRawValue()[i]['mtax'] ?? this.jmisrv.mtax ?? '0';
    switch (mtax) {
      case '0':
        lctaxmoney = Math.round(tanka * lctaxrate) * suu;
        lctoutmoney = lcmoney;
        lctinmoney = lcmoney + lctaxmoney;
        break;
      case '1':
        // 内税：税込金額に含まれる消費税（金額 × 税率 ÷ (1 + 税率)。取込と同じく切り上げ）
        lctaxmoney = Math.sign(lcmoney) * Math.ceil(Math.round(Math.abs(lcmoney) * lctaxrate * 100) / Math.round((1 + lctaxrate) * 100));
        lctoutmoney = lcmoney - lctaxmoney;
        lctinmoney = lcmoney;
        break;
      case '2':
        lctaxmoney = 0;
        lctoutmoney = lcmoney;
        lctinmoney = lcmoney;
        break;
    }
    lcgenka = Math.round((Number(ctrl.genka) || 0) * suu);
    this.frmArr.controls[i].patchValue({
      money: lcmoney,
      tgenka: lcgenka,
      taxmoney: lctaxmoney,
      toutmoney: lctoutmoney,
      tinmoney: lctinmoney
    });

    // console.log(+this.frmArr.getRawValue()[i]['pable'] - +this.frmArr.getRawValue()[i]['suu'],this.frmArr.getRawValue()[i]['spec'] == null);
    if (this.frmArr.getRawValue()[i]['pable'] == null) {
      // 在庫を読み終わるまでは在庫種別を空にして、読めてから決める。受発注の商品は「発注」に決まっているので消さない
      // （消すと、在庫を読んだあとで「要確認」になり、保存しても発注伝票ができない）
      if (!this.frmArr.getRawValue()[i]['ordering']) {
        this.frmArr.controls[i].patchValue({ spec: null });
      }
    } else if (+this.frmArr.getRawValue()[i]['pable'] - +this.frmArr.getRawValue()[i]['suu'] >= 10 && this.frmArr.getRawValue()[i]['spec'] == null) {
      this.frmArr.controls[i].patchValue({ spec: '1' });
    } else if (+this.frmArr.getRawValue()[i]['pable'] - +this.frmArr.getRawValue()[i]['suu'] < 10 && this.frmArr.getRawValue()[i]['spec'] == null) {
      this.frmArr.controls[i].patchValue({ spec: '0' });
    }

    if (!this.isDaibiki(this.frmArr.controls[i].value.gcode)) {
      this.fixDaibiki();
    }
    this.calcTot();
  }
  setAll(chked: boolean) {
    this.frmArr.controls
      .forEach(control => {
        control.patchValue({ chk: chked });
      })
    this.refresh();
  }

  /** 空の明細行だけが原因のエラーなら、個口計算・保存はできる（テンプレートから使う） */
  readonly validIgnoringEmpty = validIgnoringEmpty;

  setKoguchi() {
    // 最後の欄の Enter で足した空の行は消してから計算する
    dropEmptyMei(this.frmArr);
    // console.log(this.frmArr);
    let i: number = 0;
    let forDel: number[] = [];
    let calc: { [key: string]: number; } = {};
    let sour: { [key: string]: number; } = {};
    let kogu: number = 0;
    let mall: number = 0;
    let obi: number = 0;
    this.frmArr.controls.forEach(control => {
      // console.log('setKoguchi',control.value,control.value.gcode.indexOf('CB'));
      if (!control.value.gcode.indexOf('Z01') || !control.value.gcode.indexOf('Z02') || control.value.gcode == 'MALL') {
        forDel.push(i);
        // console.log(control.value.gcode,i);
      } else if (control.value.gskbn == '0' || control.value.gskbn == '1') {
        if (/^CB.*SV$/.test(control.value.gcode)) {
          mall += +control.value.suu;
        } else if (control.value.koguchi) {
          if (sour[control.value.send] > 0) {
            sour[control.value.send] += +control.value.suu;
          } else {
            sour[control.value.send] = +control.value.suu;
          }
          kogu += (+control.value.koguchi * +control.value.suu);
        } else if (+control.value.max > 0) {
          if (calc[control.value.send] > 0) {
            calc[control.value.send] += (+control.value.suu / +control.value.max);
          } else {
            calc[control.value.send] = (+control.value.suu / +control.value.max);
          }
        }
        if (control.value.gcode.indexOf('CB') > -1) {
			
          obi += +control.value.suu;
        }		
      }
      i += 1;

    })	  
	// console.log('kogu',obi,this.jmisrv.obisu); 
	this.jmisrv.obisu = obi;
    forDel.reverse().forEach(fordel => {
      this.frmArr.removeAt(fordel);
    })
    // console.log(calc,sour);
    let j: number = this.memsrv.adrs.findIndex(obj => obj.eda == this.parentForm().getRawValue()['nadr']);
    const parentForm = this.parentForm();
    if (j > -1) {
      let sufi: string = "";
      // console.log(this.parentForm.value,j);
      if (!this.memsrv.adrs[j].region.indexOf('北海道')) {
        sufi = '-01';
      } else if (!this.memsrv.adrs[j].region.indexOf('沖縄県')) {
        sufi = '-47';
      }
      for (let kbn in calc) {
        kogu += Math.ceil(calc[kbn]);
        if (sour[kbn] > 0) {
          sour[kbn] += Math.ceil(calc[kbn]);
        } else {
          sour[kbn] = Math.ceil(calc[kbn]);
        }
      }
      for (let kbn in sour) {
        let lcgcd: string;
        if (kbn == 'null') {
          lcgcd = 'Z01' + sufi;
        } else {
          lcgcd = 'Z01' + '-' + kbn + sufi;
        }
        this.insRows([lcgcd + "\t" + sour[kbn]], false);
      }
	// 代引き手数料計算	  
      // Z02／Z02-2 は商品＋送料（税抜）で決める。送料の行は後から金額が入るので、そのときにも calcMei で合わせ直す
      if (parentForm.value.pcode == '9') {
        this.insRows([this.daibikiCode() + "\t" + "1"], false);
      }
	  
      if (mall > 0) {
        this.insRows(["MALL" + "\t" + mall], false);
      }
    }  

    this.autoFil();
    this.parentCtl().okurisuu.setValue(kogu);
  }

  async setJmeikbn(kbn: string) {
    let i: number = 0;
    // console.log(kbn);
    // if (this.parentForm.value.jdstatus == null) {
      // this.parentForm.get('jdstatus').setValue("0");
    // }
    this.frmArr.controls
      .forEach(control => {
        if (control.value.chk) {
          // console.log(control.value);
          control.patchValue({ spec: kbn });
          i += 1;
          if (kbn == "3" && this.hatden.indexOf(control.value.vcode) == -1) {
            this.hatden.push(control.value.vcode);
          } else if (kbn == "6" && this.movden.indexOf(control.value.scode) == -1) {
            this.movden.push(control.value.scode);
          }
        }
      })
    this.refresh();
    this.usrsrv.toastInf(i + '件変更しました。まだ、保存されていません。');
  }

  /**
   * 受発注の明細（在庫種別 3。商品マスタの「受発注」の商品は品番を入れると 3 になる）のうち、まだ発注していない
   * （在庫状態詳細に発注伝票番号が無い）ものから、仕入先・倉庫ごとに発注伝票を作る（受注伝票の保存の直前に呼ぶ）。
   * 受注明細の在庫状態詳細（spdet）に発注伝票番号、発注明細に受注伝票番号・行番号を入れ、受注伝票と同じ処理で保存する。
   * 原価・税率は発注伝票の画面と同じく単価マスタ（今日より前の最新）から、税区分・通貨は仕入先マスタから取る
   */
  async makeOrders(jdenno: number): Promise<AutoOrders> {
    const rows = this.frmArr.controls.filter(c => {
      const v = c.getRawValue();
      return v.spec == '3' && !String(v.spdet ?? '').trim() && String(v.gcode ?? '').trim() && Number(v.suu) > 0;
    });
    if (rows.length == 0) {
      return NO_ORDERS;
    }
    const today = this.usrsrv.formatDate(new Date());
    const gcodes = [...new Set(rows.map(c => String(c.getRawValue().gcode)))];
    const Get = gql`
      query get_order_goods($id: smallint!, $gcodes: [String!]!, $day: date!) {
        msgoods(where: {id: {_eq: $id}, gcode: {_in: $gcodes}}) {
          gcode
          msggroup { vcode }
          msgtankas(limit: 1, where: {day: {_lt: $day}}, order_by: {day: desc_nulls_last}) { genka taxrate }
        }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ msgoods: { gcode: string; msggroup: { vcode: string } | null; msgtankas: { genka: number | null; taxrate: string | null }[] }[] }>({
      query: Get, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid, gcodes, day: today }
    }));
    if (res.error) {
      throw res.error;
    }
    const goods = new Map((res.data?.msgoods ?? []).map(g => [g.gcode, g]));
    if (this.vensrv.vends.length == 0) {
      await this.vensrv.getVendors();
    }
    // 仕入先・倉庫ごとにまとめる
    const groups = new Map<string, AbstractControl[]>();
    for (const c of rows) {
      const v = c.getRawValue();
      const vcode = String(v.vcode ?? goods.get(v.gcode)?.msggroup?.vcode ?? '').trim();
      if (!vcode) {
        throw new Error('品番 ' + v.gcode + ' の仕入先が商品グループに登録されていないため、発注伝票を作れません');
      }
      const k = vcode + '\t' + (v.scode ?? '');
      groups.set(k, [...(groups.get(k) ?? []), c]);
    }
    const ret: AutoOrders = { hatden: [], hatmei: [], zaiko: [], made: [] };
    const now = new Date();
    const by = this.usrsrv.staff.code;
    for (const [k, cs] of groups) {
      const [vcode, scode] = k.split('\t');
      const vend = this.vensrv.getVendor(vcode);
      const hdno = Number(await this.usrsrv.getNumber('hdenno', 1));
      const mtax = vend?.mtax ?? '0';
      let gtotal = 0;
      let tax = 0;
      const lines: HatmeiInput[] = cs.map((c, i) => {
        const v = c.getRawValue();
        const t = goods.get(v.gcode)?.msgtankas[0];
        const genka = Number(t?.genka ?? 0);
        const taxrate = t?.taxrate ?? v.taxrate ?? '10';
        const money = genka * Number(v.suu);
        gtotal += money;
        if (mtax == '0') {
          tax += money * Number(taxrate) / 100;
        }
        return {
          id: this.usrsrv.compid, denno: hdno, line: i + 1, day: today, inday: null,
          gcode: v.gcode, gtext: v.gtext ?? '', suu: Number(v.suu), genka, money, taxrate, mmemo: v.mmemo ?? '',
          spec: null, jdenno, jline: Number(v.line), yday: null, ydaykbn: null, mtax
        } as unknown as HatmeiInput;
      });
      // 受注明細に発注伝票番号を入れる（受注伝票から発注伝票をたどる）
      cs.forEach(c => c.patchValue({ spdet: String(hdno) }));
      ret.hatmei.push(...lines);
      ret.hatden.push({
        id: this.usrsrv.compid, denno: hdno, vcode, day: today, scode, tcode: by, autoproc: true,
        dmemo: '受注伝票' + jdenno + 'から自動作成', inmemo: '', gtotal, tax, total: gtotal + tax,
        currency: vend?.currency ?? 'JPY', created_at: now, created_by: by, updated_at: now, updated_by: by,
        hdstatus: this.hmisrv.getHdsta(lines)
      } as unknown as HatdenNew);
      ret.zaiko.push(...this.hmisrv.hatuOf(scode, today, lines));
      ret.made.push({ denno: hdno, vcode });
    }
    return ret;
  }

  /** まだ発注していない受発注の明細の行数（保存すると発注伝票を作る） */
  unordered(): number {
    return this.frmArr.getRawValue().filter(v => v.spec == '3' && !String(v.spdet ?? '').trim() && String(v.gcode ?? '').trim()).length;
  }

  /** 受注伝票を保存できなかったとき、makeOrders で入れた発注伝票番号を明細から消す（次の保存で作り直すため） */
  undoOrders(o: AutoOrders) {
    const dnos = new Set(o.made.map(m => String(m.denno)));
    this.frmArr.controls.forEach(c => {
      if (dnos.has(String(c.getRawValue().spdet ?? ''))) {
        c.patchValue({ spdet: null });
      }
    });
  }

  async toFrmsup() {
    //仕入先１件分の処理
    this.jmisrv.denno = await this.jmisrv.getDenno();
    let hdno = await this.usrsrv.getNumber('hdenno', 1);
    let jmei: string[] = [];
    this.frmArr.controls
      .forEach(control => {
        // console.log(control,this.hatden[0]);
        // console.log(control.get('spec').value=="3",control);
        if (rowCtl<RowField>(control).spec.value == "3" && rowCtl<RowField>(control).vcode.value == this.hatden[0]) {
          jmei.push(control.value.gcode + "\t" + control.value.suu + "\t"
            + this.jmisrv.denno + "\t" + rowCtl<RowField>(control).line.value);
          control.patchValue({ spdet: hdno });
        }
      })
    localStorage.setItem(this.jmisrv.denno + 'MWSYS_FRMSUPPLY',
      JSON.stringify({
        vcd: this.hatden[0],
        mei: jmei
      }));
    this.usrsrv.openFrmCre('/frmsupply', hdno, this.jmisrv.denno + 'MWSYS_FRMSUPPLY');
    this.hatden.shift();
  }

  async toFrmmov() {
    this.jmisrv.denno = await this.jmisrv.getDenno();
    let mdno = await this.usrsrv.getNumber('mdenno', 1);
    let jmei: string[] = [];
    this.frmArr.controls
      .forEach(control => {
        // console.log(control,this.hatden[0]);
        // console.log(control.get('spec').value=="3",control);
        if (rowCtl<RowField>(control).spec.value == "6" && control.value.scode == this.movden[0]) {
          jmei.push(control.value.gcode + "\t" + control.value.suu + "\t"
            + this.jmisrv.denno + "\t" + rowCtl<RowField>(control).line.value);
          control.patchValue({ spdet: mdno });
        }
      })
    localStorage.setItem(this.jmisrv.denno + 'MWSYS_FRMMOVE',
      JSON.stringify({
        outcode: this.parentForm().value.scode,
        incode: this.movden[0],
        mei: jmei
      }));
    this.usrsrv.openFrmCre('/frmmove', mdno, this.jmisrv.denno + 'MWSYS_FRMMOVE');
    this.movden.shift();
  }


  delRow(row: number) {
    this.frmArr.removeAt(row);
    this.autoFil();
  }
  insRow(flgCP: boolean, row: number) {
    // console.log(flgCP, row);
    if (flgCP) {
      this.frmArr.insert(row, this.createRow(row, this.frmArr.controls[row - 1].value));
    } else {
      this.frmArr.insert(row, this.createRow(row));
    }
    this.autoFil();
  }
  autoFil() {
    let i: number = 0;
    this.frmArr.controls
      .forEach(control => {
        control.patchValue({ line: i + 1 });
        i = i + 1;
      })

    this.calcTot();
  }
  addRows(rows: number) {
    for (let i = 0; i < rows; i++) {
      this.frmArr.push(this.createRow(i + 1));
    }
    this.refresh();
  }
  createRow(i: number, jyumei?: mwI.Jyumei) {
    // console.log('createRow',i,jyumei);
    let lcArr: FormArray = this.fb.array([]);
    let lcAr2: FormArray = this.fb.array([]);
    if (jyumei?.gskbn == "0" || jyumei?.gskbn == "1") { //数量区分"0：在庫品"または、"1：セット品"の場合
      jyumei.msgzais.forEach(e => {
        if (e.msgoods.gskbn == "0") { //数量区分"0：在庫品"の場合
          lcArr.push(this.fb.group({ zcode: e.zcode, irisu: e.irisu, msgoods: e.msgoods }));
          // lcAr2.push({eda:i,gcode:e.zcode,suu:e.irisu*jyumei?.suu,spec:null,spdet:null});
        }
      });
      jyumei.trjyumzais.forEach(e => {
        lcAr2.push(this.fb.group(e));
      });
    }
    return this.fb.group({
      chk: [''],
      line: [{ value: i, disabled: true }],
      gcode: [jyumei?.gcode, Validators.required],
      gtext: [jyumei?.gtext],
      suu: [jyumei?.suu, Validators.required], // 数量が未入力の明細は保存できない（キープ表・出荷指示で数量が分からないため）
      unit: [jyumei?.unit],
      tanka: [jyumei?.tanka],
      toutmoney: [{ value: jyumei?.toutmoney, disabled: true }],
      tinmoney: [{ value: jyumei?.tinmoney, disabled: true }],
      mmemo: [jyumei?.mmemo],
      spec: [jyumei?.spec],
      spdet: [jyumei?.spdet],
      pable: [{ value: jyumei?.pable, disabled: true }],
      genka: [jyumei?.genka],
      scode: [jyumei?.scode],
      sday: [jyumei?.sday],
      tanka1: [{ value: jyumei?.tanka1, disabled: true }],
      money: [{ value: jyumei?.money, disabled: true }],
      mtax: [jyumei?.mtax],
      tgenka: [{ value: jyumei?.tgenka, disabled: true }],
      taxmoney: [jyumei?.taxmoney],
      taxrate: [jyumei?.taxrate],
      currency: [jyumei?.currency],
      gskbn: [jyumei?.gskbn],
      max: [jyumei?.max],
      koguchi: [jyumei?.koguchi],
      ordering: [jyumei?.ordering],
      send: [jyumei?.send],
      vcode: [jyumei?.vcode],
      gkbn: [jyumei?.gkbn],
      code: [jyumei?.code],
      hgcode: [jyumei?.hgcode],
      tanano: [jyumei?.tanano],
      msgzais: lcArr,
      trjyumzais: lcAr2
    });

  }

  gcdHelp(i: number): void {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    dialogConfig.panelClass = 'full-screen-modal';
    dialogConfig.data = {
      gcode: this.frmArr.controls[i].value.gcode,
      tkbn: ['0']
    };
    let dialogRef = this.dialog.open(GcdhelpComponent, dialogConfig);

    dialogRef.afterClosed().subscribe(
      data => {
        if (typeof data != 'undefined') {
          this.updGds(i, data.gcode);

        }
      }
    );
  }
  /** 在庫状態詳細が入荷引当（「仕入<仕入伝票番号>」。services/nyuhik.service）なら仕入伝票番号 */
  sdennoOf(spdet: string | null | undefined): string | null {
    const m = /^仕入(\d+)$/.exec(String(spdet ?? '').trim());
    return m ? m[1] : null;
  }
  spdetHelp(i: number): void {
    let dialogConfig = new MatDialogConfig();
    let gcd: string = "";
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    if (this.frmArr.controls[i].value.spec == "8") {
      gcd = this.frmArr.controls[i].value.gcode;
    } else if (this.frmArr.controls[i].value.spec == "9") {
      gcd = this.frmArr.controls[i].value.hgcode
      console.log(gcd);
      if (gcd == undefined) {
        this.usrsrv.toastWar("加工前品番が商品マスタに登録されていません");
        return void (0);
      }
    } else {
      return void (0);
    }
    // dialogConfig.panelClass= 'full-screen-modal';
    this.apollo.watchQuery<NymatResult>({
      query: Query.GetTran,
      variables: {
        id: this.usrsrv.compid,
        gcd: gcd
      },
    })
      .valueChanges
      .subscribe(({ data }) => {
        console.log(data);
        if (!data) {
          return;
        }
        const result = data as NymatResult;
        if (result.vnymat.length == 0) {
          this.usrsrv.toastWar("入荷予定が見つかりません");
        } else {
          dialogConfig.data = {
            nymat: result.vnymat,
            suu: this.frmArr.controls[i].value.suu
          };
          let dialogRef = this.dialog.open(SpdethelpComponent, dialogConfig);

          dialogRef.afterClosed().subscribe(
            data => {
              if (typeof data != 'undefined') {
                // console.log(data,data.denno || '_' || data.line);
                // this.frmArr.controls[i].get('spec').setValue('8');
                rowCtl<RowField>(this.frmArr.controls[i]).spdet.setValue(data.denno + '_' + data.line);
              }
            }
          );
        }
      });
  }
  jyumZai(i: number): void {
    let dialogConfig = new MatDialogConfig();
    let lcdata: JmzaiRow[] = [];
    // console.log('jyumZai',this.getMtbl(i,'trjyumzais'),this.frmArr.controls[i].get('trjyumzais'));
    this.getMtbl(i, 'trjyumzais').controls.forEach(e => {
      let j: number = this.setZai[i].findIndex(obj => obj.gcode == e.value.gcode);
      if (j > -1) {
        lcdata.push({ eda: e.value.eda, gcode: e.value.gcode, suu: e.value.suu, spec: e.value.spec, spdet: e.value.spdet, pable: (this.setZai[i][j]?.stock - this.setZai[i][j]?.hikat - this.setZai[i][j]?.keepd - (this.setZai[i][j]?.kakod ?? 0)) });
      }
    });

    // console.log(lcdata);
    dialogConfig.data = {
      tbldata: lcdata,
      scode: this.frmArr.controls[i].value.scode
    };
    let dialogRef = this.dialog.open(JmzaitblComponent, dialogConfig);

    dialogRef.afterClosed().subscribe(
      data => {
        if (typeof data != 'undefined') {
          // console.log(data);
          this.getMtbl(i, 'trjyumzais').clear();
          data.forEach((e: JmzaiRow) => this.getMtbl(i, 'trjyumzais').push(this.fb.group(e)));

        }
      }
    );
  }
  updGds(i: number, value: string): void {
    let val: string = this.usrsrv.convUpper(value);
    rowCtl<RowField>(this.frmArr.controls[i]).gcode.setValue(val);
    this.apollo.watchQuery<GoodResult>({
      query: Query.GetGood,
      variables: {
        id: this.usrsrv.compid,
        gds: val,
        day: this.parentForm().value.day,
        sptnk: this.jmisrv.sptnkbn
      },
    })
      .valueChanges
      .subscribe(async ({ data }) => {
		// console.log(data);
        if (!data) {
          return;
        }
        let msgds = (data as GoodResult).msgoods_by_pk;
        // 外貨の原価は受注日のレート（為替レートマスタ）で円にする
        const t0c = msgds?.msgtankas[0]?.currency?.trim();
        const rate = t0c && t0c != 'JPY' ? await this.ratesrv.rate(t0c, this.parentForm().value.day) : 1;
        if (msgds == null) {
          this.usrsrv.toastWar("商品コード" + val + "は登録されていません");
          rowCtl<RowField>(this.frmArr.controls[i]).gcode.setErrors({ 'incorrect': true });
        } else {
          rowCtl<RowField>(this.frmArr.controls[i]).gcode.setErrors(null);
          this.frmArr.controls[i].patchValue(msgds);
          this.frmArr.controls[i].patchValue(msgds.msggroup);
          // 単価が未登録の商品（GOODS-OEM など）は単価の行が無い。無いときも税率・税区分は入れる（手で単価を入れたとき税込金額・合計が出るように）
          const t0 = msgds.msgtankas[0];
          if (t0) {
            this.frmArr.controls[i].patchValue(t0);
          }
          this.frmArr.controls[i].patchValue({ scode: this.parentForm().value.scode });
          setSuu1(this.frmArr.controls[i]);
          let lctanka: number | null = null;
          let lcgenka: number = 0;
          if (t0 && t0c && t0c != 'JPY') {
            lcgenka = Math.round((t0.genka) * rate);
          } else {
            lcgenka = t0?.genka ?? 0;
          }
          let j: number = -1;
          if (t0) {
            j = msgds.msgsptnks.findIndex(obj => obj.sptnkbn == this.jmisrv.sptnkbn);
          }
          if (j > -1) {
            lctanka = msgds.msgsptnks[j].sptanka;
          } else if (t0) {
            lctanka = t0[('tanka' + this.jmisrv.tankakbn) as TankaKey];
          }
          this.frmArr.controls[i].patchValue({
            mtax: this.jmisrv.mtax,
            taxrate: t0?.taxrate ?? '10',
            tanka1: t0?.['tanka1'] ?? null,
            // 単価が 0・未登録の商品（Z06・Z14 など手で入れる商品）は 0 を入れず空にする（0 を消す手間を省く）
            tanka: lctanka ? lctanka : null,
            genka: lcgenka
          });
          if (msgds.ordering) {
            this.frmArr.controls[i].patchValue({ spec: '3' });
            if (this.hatden.indexOf(msgds.msggroup.vcode) == -1) {
              this.hatden.push(msgds.msggroup.vcode);
            }
            // } else { 
            // 加工品かどうか判定
            // let msgds.msgstit.forEach(e => {

            // });

          } else {
            this.setKakoSpec(i, val, msgds.msggroup?.code ?? '');
          }
          this.getMtbl(i, 'msgzais').clear(); // 商品コードを変えたとき、前の商品の構成品を残さない
          this.getMtbl(i, 'trjyumzais').clear();
          let k: number = 0; // 構成品の枝番
          msgds.msgzais.forEach(e => {
            let arr = []
            if (e.msgoods.gskbn == "0") {
              this.getMtbl(i, 'msgzais').push(this.fb.group({ zcode: e.zcode, irisu: e.irisu }));
              k += 1;
              this.getMtbl(i, 'trjyumzais').push(this.fb.group({ eda: k, gcode: e.zcode, suu: e.irisu, spec: null, spdet: null }));
            }
          });
          // console.log(this.getMtbl(i,'msgzais'),this.getMtbl(i,'trjyumzais'));
          this.setPable(i, val, msgds.msgzais);
          this.calcMei(i);
          // if (val.match(/KD2/)) {
          //   this.frmArr.controls[i].patchValue({ mbikou: '純白' });
          // } else if (val.match(/KU13.*-k/)) {
          //   this.frmArr.controls[i].patchValue({ mbikou: '極真生成' });
          // } else if (val.match(/KU9.*-k/)) {
          //   this.frmArr.controls[i].patchValue({ mbikou: '極真純白' });
          // }
          // this.calcTot();
          // this.jmisrv.subject.complete();
        }
        // console.log(this.frmArr);
        this.jmisrv.subject.next(true);
      }, (error) => {
        console.log('error query get_good', error);
      });
  }

  /**
   * 商品グループ・受注の顧客で加工マスタがあれば、在庫種別をマスタの種類（6 刺繍依頼 / 7 プリント）にする。
   * 受発注（3）・キープ（2）などを手で選んであるときは変えない（空・通常〈0〉・引当〈1〉のときだけ）
   */
  private setKakoSpec(i: number, gcd: string, grpcode: string) {
    const mcode = String(this.parentForm().value.mcode ?? '');
    if (!grpcode || !mcode) {
      return;
    }
    this.kakosrv.kindOf(grpcode, mcode).then(kind => {
      const ctl = this.frmArr.controls[i];
      if (!kind || !ctl || ctl.getRawValue().gcode != gcd) {
        return;
      }
      const spec = ctl.getRawValue().spec;
      if (spec == null || spec == '0' || spec == '1') {
        ctl.patchValue({ spec: kind });
        rowCtl<RowField>(ctl).spec.setErrors(null);
        this.jmisrv.subject.next(true);
        this.cdRef.markForCheck();
      }
    });
  }

  /**
   * 全部の明細について、加工マスタがあれば在庫種別をマスタの種類にする（参照登録で明細を写したとき）。
   * 変える条件は setKakoSpec と同じ（空・通常〈0〉・引当〈1〉のときだけ）
   */
  async setKakoSpecs() {
    const mcode = String(this.parentForm().value.mcode ?? '');
    const gcodes = this.frmArr.getRawValue().map(r => String(r.gcode ?? '')).filter(g => g);
    if (!mcode || gcodes.length == 0) {
      return;
    }
    try {
      const groups = await this.kakosrv.groupsOf(gcodes);
      const kinds = await this.kakosrv.kindsOf([...groups.values()], mcode);
      if (kinds.size == 0) {
        return;
      }
      this.frmArr.controls.forEach(ctl => {
        const r = ctl.getRawValue();
        const kind = kinds.get(groups.get(String(r.gcode ?? '')) ?? '');
        if (kind && (r.spec == null || r.spec == '0' || r.spec == '1')) {
          ctl.patchValue({ spec: kind });
          rowCtl<RowField>(ctl).spec.setErrors(null);
        }
      });
      this.jmisrv.subject.next(true);
      this.cdRef.markForCheck();
    } catch (e) {
      console.log('error kako specs', e);
    }
  }

  setPable(i: number, gcd: string, msgzais: GzaiRef[]) {
    // console.log(gcd, this.frmArr.controls[i].value.gskbn);
    this.frmArr.controls[i].patchValue({ pable: null });
    this.jmisrv.subject.next(true);
    if (this.frmArr.controls[i].value.gskbn == "0") {
      this.stcsrv.getStock(gcd, this.frmArr.controls[i].value.gskbn, this.frmArr.controls[i].value.scode).then(result => {
        // console.log(result);
        let lcpable = (result[0]?.stock - result[0]?.hikat - result[0]?.keepd - (result[0]?.kakod ?? 0)) || 0;
        this.frmArr.controls[i].patchValue({ pable: lcpable });
        if (lcpable > 0 && this.frmArr.getRawValue()[i]['spec'] == '3') {
          this.usrsrv.toastWar('品番' + gcd + 'は受発注商品ですが、受注可能数が' + lcpable + 'です');
        } else if (lcpable < 10 && (this.frmArr.getRawValue()[i]['spec'] == null || this.frmArr.getRawValue()[i]['spec'] == '0')) {
          this.usrsrv.toastWar('品番' + gcd + 'の受注可能数が' + lcpable + 'です');
        }
        this.calcMei(i);
        if (this.frmArr.getRawValue()[i]['spec'] == null) {
          rowCtl<RowField>(this.frmArr.controls[i]).spec.setErrors({ 'required': true });
        }
        this.jmisrv.subject.next(true);
      });
    } else if (this.frmArr.controls[i].value.gskbn == "1") {
      this.stcsrv.getSetZai(this.frmArr.controls[i].value.scode, msgzais).then(result => {
        this.setZai[i] = result;
        let lcpable = this.stcsrv.getPaabl(result);
        this.frmArr.controls[i].patchValue({ pable: lcpable });
        if (lcpable > 10 && this.frmArr.getRawValue()[i]['spec'] == null) {
          this.frmArr.controls[i].patchValue({ spec: '1' });
        } else if (lcpable < 10 && this.frmArr.getRawValue()[i]['spec'] == null) {
          this.usrsrv.toastWar('品番' + gcd + 'の受注可能数が' + lcpable + 'です');
        }
        this.calcMei(i);
        if (this.frmArr.getRawValue()[i]['spec'] == null) {
          rowCtl<RowField>(this.frmArr.controls[i]).spec.setErrors({ 'required': true });
        }
        this.jmisrv.subject.next(true);
      });
    }
  }

  changeSpec(i: number) {
    if (this.frmArr.getRawValue()[i]['spec'] == null) {
      rowCtl<RowField>(this.frmArr.controls[i]).spec.setErrors({ 'required': true });
    } else {
      rowCtl<RowField>(this.frmArr.controls[i]).spec.setErrors(null);
    }
  }
  changeTax(i: number, value: string) { // 入力欄からは文字列が渡される
    const lcmoney: number = this.frmArr.controls[i].value.suu * this.frmArr.controls[i].value.tanka;
    if (this.frmArr.getRawValue()[i]['mtax'] == "0") {
      const lctax: number = Number(value.replace(/,/g, '')); // 消費税金額（入力欄の値は文字列。桁区切りのカンマを除いて数値にする）
      this.frmArr.controls[i].patchValue({ tinmoney: (lcmoney + lctax) });
    }
  }
  private parentCtl(): Record<ParentField, AbstractControl> {
    return this.parentForm().controls as Record<ParentField, AbstractControl>;
  }
  get frmArr(): FormArray {
    return this.parentForm().get('mtbl') as FormArray;
  }

  getMtbl(i: number, fnm: string): FormArray {
    return this.frmArr.controls[i].get(fnm) as FormArray;
  }

  toggleCols() {
    // console.log(this.flgCol,this.displayedColumns);
    if (this.flgCol) {
      this.displayedColumns = this.defCol;
      this.flgCol = false;

    } else {
      this.displayedColumns = this.defCol.concat(this.addCol);
      this.flgCol = true;
    }
    this.refresh();
  }

  frmVal(i: number, fld: string): string {
    return this.frmArr.getRawValue()[i][fld];
  }

  pasteFromClipboard(flg: boolean) {
    // if(navigator.clipboard){
    navigator.clipboard.readText()
      .then((text) => {
        // console.log(text);
        let rowData = text.split("\n");
        this.insRows(rowData, flg);
        // console.log(this.frmArr.length);
        this.parentForm().markAsDirty();
      });
    // }
  }
  insRows(rowData: string[], flg: boolean) { //true:洗い替え、false：追加
    let i: number = 0;
    if (flg) {
      this.frmArr.clear();
    } else {
      i = this.frmArr.length;
    }
    rowData.forEach((row) => {
      let col = row.split("\t");
      // console.log(col,row);
      if (col[0] != "") {
        let jmei: mwI.Jyumei = {
          line: i,
          gcode: col[0],
          gtext: '',
          suu: +col[1],
          unit: null,
          tanka: (col[2] ?? +col[2]) as unknown as number, // 貼り付けた文字列のまま（従来どおり。数値には変換されない）
          toutmoney: 0,
          tinmoney: 0,
          mmemo: null,
          spec: null,
          spdet: null,
          pable: 0,
          genka: 0,
          scode: this.parentCtl().scode.value,
          sday: null,
          tanka1: 0,
          money: 0,
          mtax: null,
          tgenka: 0,
          taxmoney: 0,
          taxrate: null,
          currency: null,
          gskbn: null,
          max: null,
          koguchi: null,
          ordering: null,
          send: null,
          vcode: null,
          gkbn: null,
          code: null,
          hgcode: null,
          tanano: null,
          msgzais: [],
          trjyumzais: []
        }
        this.frmArr.push(this.createRow(i + 1, jmei));
        this.updGds(i, col[0]);
        i += 1;
      };
    });
    this.refresh();
  }
  copyData() {
    this.copyToClipboard = objectToArray(this.defCol.concat(this.addCol));
    this.frmArr.getRawValue().forEach(row => {
      if (row.gcode !== '') {
        this.copyToClipboard += objectToArray(row);
      }
    })
    this.usrsrv.toastInf('明細をクリップボードにコピーしました');
  }
  refresh(): void {
    this.dataSource.paginator = this.paginator() ?? null;
    this.dataSource.data = this.frmArr.controls;
    this.jmisrv.subject.next(true);
    // console.log(this.frmArr.controls);
  }

  setJyumei(data: mwI.Trjyuden) { //skbn:受注伝票出荷区分
    this.frmArr.clear();
    // this.jyumei = [];
    this.jmisrv.trzaiko = [];
    let i: number = 0;

    (data.trjyumeis as JyumeiRaw[]).forEach(element => {
      // console.log(element);
      let { msgood, ...rest } = element;
      let { msggroup, ...rest2 } = msgood;
      // this.jyumei.push({ ...msggroup, ...rest, ...rest2 });
      // });


      // // console.log(this.jmisrv.jyumei);
      // this.jyumei.forEach(e => {
      //   console.log(e);
      let e = { ...msggroup, ...rest, ...rest2 } as mwI.Jyumei;
      this.frmArr.push(this.createRow(i + 1, e));
      this.setPable(i, e.gcode, e.msgzais);
      i += 1;
      //trzaikoテーブル取り消し用データ作成
      if (data.skbn != "1") {
        if (e.sday != null) {
          const sday = e.sday;
          e.trjyumzais.forEach(zai => {
            const lczai: mwI.Zaiko = {
              scode: e.scode,
              gcode: zai.gcode,
              day: sday,
              suu: zai.suu * -1
            }
            this.jmisrv.trzaiko.push(lczai);
          });
        }
      }
    });
    // 在庫品・セット品の行は setPable のあとで計算し直すが、送料（Z01）などの在庫を見ない行は計算されない。
    // 金額が空の行（おちゃのこ取込で作った伝票など）はここで計算する（空のままだと税込金額が出ず、送料計・合計にも入らない）
    this.frmArr.controls.forEach((ctl, k) => {
      const r = ctl.getRawValue();
      if (r.gskbn != '0' && r.gskbn != '1' && r.gcode && (r.toutmoney == null || r.tinmoney == null || r.taxmoney == null)) {
        this.calcMei(k);
      }
    });
    this.refresh();
  }

  /**
   * 帯と織マーク（Z14）の数（No.10。受注伝票ですぐ分かるように）。
   * 帯かどうかは刺繍指示書（帯）と同じく、色・号の表（SIJI_MST）にある品番で判定する（帯留め CBSPW-BK などは数えない）。
   * 内訳は色 × 号ごとの本数
   */
  obiInfo(): { obi: number; ori: number; tip: string } {
    let obi = 0;
    let ori = 0;
    const by = new Map<string, number>();
    for (const r of this.frmArr.getRawValue()) {
      const g = String(r.gcode ?? '').trim().toUpperCase();
      const n = Number(r.suu) || 0;
      const s = sijiOf(g);
      if (s) {
        obi += n;
        const key = s.color.replace(/\s+/g, '') + ' ' + s.size + '号';
        by.set(key, (by.get(key) ?? 0) + n);
      } else if (/^Z14/.test(g)) {
        ori += n;
      }
    }
    const tip = [...by].map(([k, n]) => k + '：' + n + '本').join('、');
    return { obi, ori, tip };
  }

  /** 最後の明細の最後の欄で Enter（No.9）。品番が入っていれば新しい行を足し、その品番の欄へ進む */
  addLastRow() {
    const last = this.frmArr.length - 1;
    if (this.canEdit && last >= 0 && String(this.frmArr.getRawValue()[last]?.gcode ?? '').trim() !== '') {
      this.addNewrow(last);
    }
  }

  addNewrow(i: number) {
    this.gcdInps.changes.pipe(take(1)).subscribe({  //最後に更新されたformArray内の項目にフォーカスを当てる
      next: changes => {
        changes.last.nativeElement.focus()
      }
    })
    if (i + 1 == this.frmArr.length) {
      this.frmArr.push(this.createRow(i + 2));
    }
    this.refresh();
  }
  getIdx(index: number) {
    const paginator = this.paginator() ?? null;
    if (paginator) {
      return index + paginator.pageSize * paginator.pageIndex;
    } else {
      return index;
    }
    // console.log(index);
  }
  getKkrt(i: number): number | undefined {
    const lcteika: number = +this.frmArr.getRawValue()[i]['tanka1'];
    const lctanka: number = +this.frmArr.getRawValue()[i]['tanka'];
    const lctaxrate: number = +this.frmArr.getRawValue()[i]['taxrate'] / 100;
    switch (this.frmArr.getRawValue()[i]['mtax']) {
      case '0':
        return ((lctanka * (1 + lctaxrate)) / lcteika);
        break;
      case '1':
        return (lctanka / lcteika);
        break;
      case '2':
        return ((lctanka * (1 + lctaxrate)) / lcteika);
        break;
    }

  }
  editJyumei(dno: number) {
    this.jmisrv.trjyumei = [];
    this.jmisrv.trjmzai = [];
    this.jmisrv.zaikoNew = [];
    this.frmArr.controls
      .forEach(control => {
        const row: TrjyumeiRow = {
          id: this.usrsrv.compid,
          denno: dno,
          line: this.usrsrv.editFrmval(control, 'line'),
          gcode: this.usrsrv.editFrmval(control, 'gcode'),
          gtext: this.usrsrv.editFrmval(control, 'gtext'),
          suu: this.usrsrv.editFrmval(control, 'suu'),
          // 単価を空のままにしたときは 0 で保存する（入力時に 0 を出さないようにしたため）
          tanka: this.usrsrv.editFrmval(control, 'tanka') ?? 0,
          toutmoney: this.usrsrv.editFrmval(control, 'toutmoney'),
          tinmoney: this.usrsrv.editFrmval(control, 'tinmoney'),
          mmemo: this.usrsrv.editFrmval(control, 'mmemo'),
          spec: this.usrsrv.editFrmval(control, 'spec'),
          spdet: this.usrsrv.editFrmval(control, 'spdet'),
          genka: this.usrsrv.editFrmval(control, 'genka'),
          scode: this.usrsrv.editFrmval(control, 'scode'),
          sday: this.usrsrv.editFrmday(control, 'sday'),
          tanka1: this.usrsrv.editFrmval(control, 'tanka1'),
          money: this.usrsrv.editFrmval(control, 'money'),
          mtax: this.usrsrv.editFrmval(control, 'mtax'),
          tgenka: this.usrsrv.editFrmval(control, 'tgenka'),
          taxmoney: this.usrsrv.editFrmval(control, 'taxmoney'),
          taxrate: this.usrsrv.editFrmval(control, 'taxrate'),
          gskbn: this.usrsrv.editFrmval(control, 'gskbn'),
          currency: this.usrsrv.editFrmval(control, 'currency')
        };
        this.jmisrv.trjyumei.push(row);
		let lceda:number = 0;
        control.value.msgzais.forEach((e: Pick<mwI.Gzai, 'zcode' | 'irisu'>) => {
   	      let lcsuu:number =  control.value.suu * e.irisu; 
          lceda++;
		  this.jmisrv.trjmzai.push({
            id: this.usrsrv.compid,
            denno: dno,
            line: this.usrsrv.editFrmval(control, 'line'),
            eda: lceda,
            gcode: e.zcode,
            suu: lcsuu,
            spec: this.usrsrv.editFrmval(control, 'spec'),
            spdet: this.usrsrv.editFrmval(control, 'spdet')
          });
          //保存後の在庫更新用（読込時の trzaiko と対。出荷日が入っている明細のみ）
          if (row.sday != null) {
            this.jmisrv.zaikoNew.push({ scode: row.scode, gcode: e.zcode, day: row.sday, suu: lcsuu });
          }			
        })
        // (control.get('trjyumzais') as FormArray).controls.forEach(e => {
	      // console.log('editJyumei trjyumei', control,control.value.msgzais);
		  // console.log('editJyumei trjmzai',control.value.suu,e.value.gcode);
		  // let j: number = control.value.msgzais.findIndex(obj => obj.zcode == e.value.gcode);

		  // console.log('findindex',e,j,control.value.mszais[j]);
		  // let lcsuu:number =  control.value.suu * control.value.mszais[j].irisu; 		  
          // this.jmisrv.trjmzai.push({
            // id: this.usrsrv.compid,
            // denno: dno,
            // line: this.usrsrv.editFrmval(control, 'line'),
            // eda: this.usrsrv.editFrmval(control, 'eda'),
            // gcode: this.usrsrv.editFrmval(e, 'gcode'),
            // suu: lcsuu,
            // spec: this.usrsrv.editFrmval(control, 'spec'),
            // spdet: this.usrsrv.editFrmval(control, 'spdet')
          // });
        // })

      });
	console.log('editJyumei',this.jmisrv.trjmzai);
  }

}
