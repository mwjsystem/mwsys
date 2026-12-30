import { Component, OnInit, AfterViewInit, OnDestroy, ElementRef, ViewEncapsulation, AfterViewChecked, ChangeDetectionStrategy, ChangeDetectorRef, NgZone, viewChild, inject } from '@angular/core';
import { FormGroup, FormBuilder, FormControl, FormArray, AbstractControl, Validators, ValidationErrors, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { dropEmptyMei, validIgnoringEmpty } from '../share/mei-row';
import { Subscription, firstValueFrom } from 'rxjs';
import gql from 'graphql-tag';

import { Title } from '@angular/platform-browser';
import { Router, ActivatedRoute, ParamMap } from '@angular/router';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { MatSpinner } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogConfig } from "@angular/material/dialog";
import { Apollo } from 'apollo-angular';
import * as Query from './queries.frms';

import { JmeitblComponent } from './jmeitbl.component';
import { BeforeunloadBase } from '../beforeunload-base';
import { JyumeiService, JyudenSet, JyudenNew } from './jyumei.service';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
import { BunshoService } from './../services/bunsho.service';
import { OkuriService } from './../services/okuri.service';
import { StaffService } from './../services/staff.service';
import { StoreService } from './../services/store.service';
import { MembsService, MEMBER_CHANNEL, MemberCreated } from './../mstmember/membs.service';
import { DownloadService } from './../services/download.service';
import { McdhelpComponent } from './../share/mcdhelp/mcdhelp.component';
import { JdnohelpComponent } from './../share/jdnohelp/jdnohelp.component';
import { AdredaComponent } from './../share/adreda/adreda.component';
import { OpelogComponent, OpelogParam } from './../share/opelog/opelog.component';
import { SSTATUS } from './../frminvoice/invoice.service';
import { JDST, shipNote } from './../frmship/ship-forms';
import { ShipService } from './../frmship/ship.service';
import { ClosedayService } from './../services/closeday.service';
import { AutoOrders } from './../frmsupply/hatmei.service';
import { taxIn } from './../frmrakuten/rakuten-parse';
import { DenprintComponent, DenprintData } from './denprint.component';
import { TeikeiComponent, appendLines } from './teikei.component';
import { MoveSuggestService, MovesuggestComponent, MovesuggestData, MoveCandidate, ShortRow } from './movesuggest.component';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { MatFormField, MatInput, MatSuffix, MatLabel, MatPrefix } from '@angular/material/input';
import { TabDirective } from '../core/directives/tabidx/tab.directive';
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu';
import { MatCheckbox } from '@angular/material/checkbox';
import { TmstmpComponent } from '../core/tmstmp/tmstmp.component';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { MatExpansionPanel, MatExpansionPanelHeader } from '@angular/material/expansion';
import { MatCard, MatCardHeader, MatCardTitle, MatCardContent } from '@angular/material/card';import { NuminputDirective } from '../core/directives/numinput.directive';
import { DecimalPipe, PercentPipe } from '@angular/common';
import { JdatePipe } from '../core/pipes/jdate.pipe';
import { McdtxtPipe } from '../core/pipes/mcdtxt.pipe';
import { ModetxtPipe } from '../core/pipes/modetxt.pipe';

/** get_member クエリの結果 */
interface MemberResult { msmember_by_pk: mwI.Member | null }
/** 受注入力フォームの項目名（明細の mtbl は除く） */
type JyudenField = 'torikbn' | 'mcode' | 'scde' | 'ncode' | 'nsaki' | 'nadr' | 'buntype' | 'day' | 'yday' | 'sday' | 'uday' | 'nday' | 'tcode' | 'scode' | 'skbn' | 'jcode' | 'pcode' | 'hcode' | 'hday' | 'htime' | 'okurisuu' | 'okurino' | 'dmemo' | 'nmemo' | 'smemo' | 'omemo' | 'cusden' | 'ryoate' | 'daibiki' | 'daibzei' | 'daibunrui' | 'chubunrui' | 'shobunrui' | 'tcode1' | 'gtotalzn' | 'soryozn' | 'tesuzn' | 'nebikizn' | 'taxtotal' | 'total' | 'genka' | 'hgenka' | 'egenka' | 'isaki' | 'iadr' | 'total8' | 'total10' | 'dokono' | 'eidome' | 'eicode' | 'bcode' | 'bkcode';
@Component({
    selector: 'app-frmsales',
    templateUrl: './frmsales.component.html',
    styleUrls: ['./../app.component.scss'],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '(window:beforeunload)': 'beforeUnload($event)'
    },
    imports: [MatToolbar, MatButton, MatIcon, MatTooltip, MatFormField, MatInput, FormsModule, TabDirective, MatIconButton, MatSuffix, MatMenuTrigger, MatMenu, MatMenuItem, ReactiveFormsModule, MatCheckbox, TmstmpComponent, MatLabel, MatSelect, MatOption, MatDatepickerInput, MatDatepickerToggle, MatDatepicker, MatPrefix, MatExpansionPanel, MatExpansionPanelHeader, MatCard, MatCardHeader, MatCardTitle, NuminputDirective, MatCardContent, JmeitblComponent, DecimalPipe, PercentPipe, JdatePipe, McdtxtPipe, ModetxtPipe]
})
export class FrmsalesComponent extends BeforeunloadBase implements OnInit, AfterViewInit, OnDestroy {
  usrsrv = inject(UserService);
  private fb = inject(FormBuilder);
  private title = inject(Title);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private elementRef = inject(ElementRef);
  private dialog = inject(MatDialog);
  bunsrv = inject(BunruiService);
  bnssrv = inject(BunshoService);
  stfsrv = inject(StaffService);
  okrsrv = inject(OkuriService);
  memsrv = inject(MembsService);
  strsrv = inject(StoreService);
  jmisrv = inject(JyumeiService);
  private dwlsrv = inject(DownloadService);
  private shipsrv = inject(ShipService);
  closesrv = inject(ClosedayService);
  private apollo = inject(Apollo);
  private overlay = inject(Overlay);
  private cdRef = inject(ChangeDetectorRef);
  private zone = inject(NgZone);

  readonly jmeitbl = viewChild.required(JmeitblComponent);
  form!: FormGroup;
  /** フォームの項目を名前で取り出す。項目名を型で限定し、存在しない名前はコンパイルで検出する */
  private get ctl(): Record<JyudenField, AbstractControl> {
    return this.form.controls as Record<JyudenField, AbstractControl>;
  }
  mode: number = 3;
  vnyuzan!: mwI.Vnyuzan;
  /** 計上先の請求伝票番号。請求済（null 以外）の伝票は編集・取消できない */
  idenno: number | null = null;
  /** 計上先の請求伝票の送付の進捗（例: 営業OK）。請求済でないときは空 */
  istatus: string = '';
  /** 受注ステータス（分類マスタ jdstatus。出荷指示フォルダ作成済など） */
  jdstatus: string = '';
  /** 返品の伝票か（伝票区分 denku = 2。現行システムから移行した返品。金額は正の値で入っている） */
  henpin = false;
  /** キープ表を送るよう促すときの理由（受注可能数が少ない商品など）。空なら促さない */
  keepSuggest: string = '';
  keepBusy = false;
  /** 出荷倉庫の在庫が足りず、他の倉庫に在庫がある明細（保存のあとに調べ、移動伝票を作るよう促す） */
  moveSuggest: MoveCandidate[] = [];
  moveBusy = false;
  private movsgsrv = inject(MoveSuggestService);
  readonly JDST = JDST;
  /** 媒体管理の選択肢（売上報告の Web の判定に使う） */
  readonly bkcodes = [
    { value: '01', viewval: 'MW Web' }, { value: '02', viewval: '楽天ストロング' }, { value: '07', viewval: '楽天FSのMW' },
    { value: '08', viewval: 'ALMAWeb' }, { value: '09', viewval: 'NiceGuyWeb' }, { value: '10', viewval: 'NAS会員Web' },
    { value: '11', viewval: 'ANA MALL' }
  ];
  /** 表示中の伝票番号（別の伝票を開いたら、キープ表の案内を消す） */
  private shownDenno = 0;
  /** 配送希望時間の候補。画面が使うたびに、いまの配送方法と読み込んだマスタに合っているかを確かめる（hktval） */
  private hktCache: { hcode: string | null; hktime: mwI.Hktime[]; hscode?: number; vals: mwI.Sval[] } = { hcode: null, hktime: [], vals: [] };
  rows: FormArray = this.fb.array([]);
  getden!: number;
  gdsttl: number = 0;
  nskVal: mwI.Sval[] = [];
  iskVal: mwI.Sval[] = [];
  overlayRef = this.overlay.create({
    hasBackdrop: true,
    positionStrategy: this.overlay
      .position().global().centerHorizontally().centerVertically()
  });
  private jyudenSub?: Subscription;
  private memberSub?: Subscription;
  /** 参照登録で元にする伝票番号（URL の mode が 5 のとき。読み込んだら新規の伝票にする） */
  private copyFrom = 0;
  /** 入金済（入金が 1 件でも登録されている）か */
  paid = false;
  /** 読み込んだときの売上日（締め日以前かの判定に使う） */
  private savedUday: string | null = null;
  /** 読み込んだときの合計金額（代引金額が合計のままか、手で変えてあるかの判定に使う） */
  private savedTotal = 0;
  /** 代引金額の自動編集: 前に見たときの合計・配送方法・明細（変わったかどうかの判定に使う） */
  private dbk = { total: 0, hcode: '', sig: '' };
  /** 伝票の切り替え中（この間は代引金額の自動編集をしない） */
  private dbkBusy = false;
  /** 顧客マスタの新規登録の知らせ（No.27） */
  private memberCh?: BroadcastChannel;

  /** 金額に関わる項目を変えられない理由（入金済・締め日以前）。無ければ空 */
  lockReason(): string {
    if (!this.jmisrv.denno || this.mode == 1) {
      return '';
    }
    const r: string[] = [];
    if (this.paid) {
      r.push('入金済');
    }
    if (this.closesrv.isClosed(this.savedUday)) {
      r.push('締め日（' + this.closesrv.closeday + '）以前');
    }
    return r.join('・');
  }

  /** 出荷日・売上日に締め日以前の日付を入れられないようにする */
  private closedValidator = (c: AbstractControl): ValidationErrors | null =>
    c.dirty && c.value && this.closesrv.isClosed(c.value) ? { closed: this.closesrv.closeday } : null;
  /**
   * タブを閉じる・読み直すときの確認。現行システムと同じく、照会のまま（変更なし）でも伝票を開いていれば出す。
   * 画面の中の移動（メニューなど）は今までどおり、変更があるときだけ確かめる（BeforeunloadGuard）
   */
  override beforeUnload(e: Event): void {
    if (this.jmisrv.denno > 0 || this.shouldConfirmOnBeforeunload()) {
      e.preventDefault();
      e.returnValue = true;
    }
  }

  constructor() {
    super();
    const title = this.title;

    title.setTitle('受注伝票(MWSystem)');
  }

  ngOnInit(): void {
    this.overlayRef.attach(new ComponentPortal(MatSpinner));
    this.form = this.fb.group({
      // jdstatus: new FormControl(''),
      torikbn: new FormControl(''),
      mcode: new FormControl(''),
      scde: new FormControl(''),
      ncode: new FormControl(''),
      nsaki: new FormControl(''),
      nadr: new FormControl(''),
      buntype: new FormControl(''),
      day: new FormControl(''),
      yday: new FormControl(''),
      sday: new FormControl('', this.closedValidator),
      uday: new FormControl('', this.closedValidator),
      nday: new FormControl(''),
      tcode: new FormControl(''),
      scode: new FormControl(''),
      skbn: new FormControl('', Validators.required),
      jcode: new FormControl('', Validators.required),
      pcode: new FormControl('', Validators.required),
      hcode: new FormControl(''),
      hday: new FormControl(''),
      htime: new FormControl(''),
      okurisuu: new FormControl(''),
      okurino: new FormControl(''),
      dmemo: new FormControl(''),
      nmemo: new FormControl(''),
      smemo: new FormControl(''),
      omemo: new FormControl(''),
      cusden: new FormControl(''),
      ryoate: new FormControl(''),
      daibiki: new FormControl(''),
      daibzei: new FormControl(''),
      // 大分類・中分類（部門）は売上報告などの集計に使うので必須（画面の required と同じ）
      daibunrui: new FormControl('', Validators.required),
      chubunrui: new FormControl('', Validators.required),
      shobunrui: new FormControl(''),
      tcode1: new FormControl(''),
      gtotalzn: new FormControl(''),
      soryozn: new FormControl(''),
      tesuzn: new FormControl(''),
      nebikizn: new FormControl(''),
      taxtotal: new FormControl(''),
      total: new FormControl(''),
      genka: new FormControl(''),
      hgenka: new FormControl(''),
      egenka: new FormControl(''),
      isaki: new FormControl(''),
      iadr: new FormControl(''),
      total8: new FormControl(''),
      total10: new FormControl(''),
      dokono: new FormControl(''),
      eidome: new FormControl(''),
      eicode: new FormControl(''),
      bcode: new FormControl(''),
      bkcode: new FormControl(''),
      mtbl: this.rows
    });
    this.ctl.total.valueChanges.subscribe(() => this.syncDaibiki());
    this.ctl.hcode.valueChanges.subscribe(() => this.syncDaibiki());
    this.bnssrv.getBuntype();
    this.bnssrv.getBunsho();
    this.okrsrv.getHaisou();
    this.okrsrv.getHokuri();
    this.okrsrv.getHktime();
    this.strsrv.getStore();
    this.bunsrv.getBunrui();
    this.closesrv.load(true).then(() => this.cdRef.detectChanges());
	// console.log('納品書タイプ',this.bnssrv.buntype);
  }
  /** 新規顧客（No.27）：別のタブで顧客マスタの新規登録を開く */
  newMember() {
    this.usrsrv.openMst('mstmember', 'new', '1');
  }

  /** 顧客マスタのタブで新規登録されたら、顧客の一覧を読み直し、受注先が空なら入れる */
  private async onMemberCreated(mcode: string) {
    await this.memsrv.reload().catch(e => console.log('error reload members', e));
    if ((this.mode == 1 || this.mode == 2) && !this.form.value.mcode && this.ctl.mcode.enabled) {
      this.ctl.mcode.setValue(mcode);
      this.changeMcd();
      this.usrsrv.toastInf('新規登録した顧客 ' + mcode + ' を受注先に入れました');
    } else {
      this.usrsrv.toastInf('顧客 ' + mcode + ' が登録されました');
    }
    this.cdRef.detectChanges();
  }

  ngOnDestroy(): void {
    this.memberCh?.close();
  }

  ngAfterViewInit(): void { //子コンポーネント読み込み後に走る
    try {
      this.memberCh = new BroadcastChannel(MEMBER_CHANNEL);
      this.memberCh.onmessage = (ev: MessageEvent<MemberCreated>) => {
        if (ev.data?.mcode) {
          this.onMemberCreated(ev.data.mcode);
        }
      };
    } catch {
      // BroadcastChannel が使えないブラウザでは、受注先を手で入れる
    }
    this.memsrv.getMembers().then(result => {
      this.route.paramMap.subscribe((params: ParamMap) => {
        if (params.get('mode') === null) {
          this.cancel();
        } else {
          this.mode = Number(params.get('mode'));
          // 5 = 参照登録（受注履歴などから）。元の伝票を照会で読み込んでから新規にする
          if (this.mode == 5) {
            this.copyFrom = Number(params.get('denno'));
            this.mode = 3;
          }
          this.refresh();
        }
        if (params.get('denno') !== null) {
          this.jmisrv.denno = Number(params.get('denno'));
          this.getJyuden(this.jmisrv.denno);
        }
      });
      this.jmisrv.observe.subscribe(flg => {
        this.cdRef.detectChanges();
      });
    });
	console.log('納品書タイプ',this.bnssrv.buntype);
  }
  /** 納品書タイプの番号（No.30。現行と同じく番号で入力できるように、選択欄の横に番号の欄を置く） */
  buntypeNo(): string {
    const c = this.form?.value?.buntype;
    return c == null || c === '' ? '' : String(Number(c));
  }
  setBuntypeNo(input: HTMLInputElement) {
    const v = input.value.trim().replace(/[０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0));
    const ctl = this.form.get('buntype')!;
    if (v === '') {
      ctl.setValue(null);
      ctl.markAsDirty();
      return;
    }
    const hit = this.bnssrv.buntype.find(e => Number(e.code) === Number(v));
    if (hit) {
      ctl.setValue(hit.code);
      ctl.markAsDirty();
    } else {
      this.usrsrv.toastWar('納品書タイプ ' + v + ' はありません');
      input.value = this.buntypeNo();
    }
  }

  /**
   * 配送希望時間の候補（伝票の配送方法の配送業者の時間帯）。
   * 配送方法は、選んだときだけでなく、伝票の読み込み・参照登録・顧客の初期値でも変わり、マスタが後から届くこともあるので、
   * 変わったときに呼ぶのではなく、配送方法とマスタから求める（同じなら前の結果を返す）
   */
  get hktval(): mwI.Sval[] {
    const hcode: string | null = this.ctl.hcode.value;
    const hktime = this.okrsrv.hktime;
    const hscode = this.okrsrv.hokuri.find(e => e.code == hcode)?.hscode;
    const c = this.hktCache;
    if (c.hcode !== hcode || c.hktime !== hktime || c.hscode !== hscode) {
      this.hktCache = {
        hcode, hktime, hscode,
        vals: hscode == null ? [] : hktime.filter(e => e.hscode == hscode).map(e => ({ value: e.code, viewval: e.name }))
      };
    }
    return this.hktCache.vals;
  }

  /** 合計金額に関わる明細の内容。読み込み後の再計算（端数など）と、明細を変えたことを区別する */
  private meiSig(): string {
    return (this.frmArr.getRawValue() as Record<string, unknown>[])
      .map(r => [r['gcode'], r['suu'], r['tanka'], r['mtax'], r['taxrate']].map(v => v ?? '').join('|')).join('\n');
  }

  /** 代引金額と代引消費税を入れる。合計金額と同じなら伝票の消費税、違う額なら税込金額から計算する */
  private putDaibiki(v: number): void {
    const n = (f: JyudenField) => Number(this.ctl[f].value) || 0;
    const rate = n('total8') > 0 && n('total10') == 0 ? 8 : 10;
    this.ctl.daibiki.setValue(v);
    this.ctl.daibzei.setValue(v == n('total') ? n('taxtotal') : taxIn(v, rate));
  }

  /** 伝票を編集できるようにしたとき、代引金額の自動編集を始める。total は代引金額と比べる元の合計金額 */
  private startDaibiki(total: number): void {
    this.dbkBusy = false;
    this.dbk = { total, hcode: this.ctl.hcode.value ?? '', sig: this.meiSig() };
    this.syncDaibiki();
  }

  /**
   * 代引の配送方法の伝票は、代引金額に合計金額を入れる（登録・変更中だけ。手で上書きできる）。
   * 明細の変更などで合計金額が変わったら入れ直し、その前の代引金額が合計金額と違っていた（手で変えてあった）ときは知らせる。
   * 代引でない配送方法に変えたら空にする。返品と、入金済・締め日以前（代引金額を変えられない）の伝票では何もしない
   */
  private syncDaibiki(): void {
    if (this.dbkBusy || (this.mode != 1 && this.mode != 2) || this.henpin || this.ctl.daibiki.disabled) {
      return;
    }
    const prev = this.dbk;
    const total = Math.max(0, Number(this.ctl.total.value) || 0);
    const hcode: string = this.ctl.hcode.value ?? '';
    const cur = this.usrsrv.convNumber(this.ctl.daibiki.value ?? 0) || 0;
    const custom = cur > 0 && cur != prev.total;
    if (total == prev.total && hcode == prev.hcode && cur > 0) {
      return;
    }
    const sig = total == prev.total ? prev.sig : this.meiSig();
    this.dbk = { total, hcode, sig };
    if (!this.okrsrv.isDaibiki(hcode)) {
      // 代引から代引でない配送方法に変えた
      if (hcode != prev.hcode && this.okrsrv.isDaibiki(prev.hcode) && cur > 0) {
        this.ctl.daibiki.setValue(null);
        this.ctl.daibzei.setValue(null);
        if (custom) {
          this.usrsrv.toastWar('代引でない配送方法に変えたので、代引金額（' + cur.toLocaleString() + '円）を空にしました');
        }
      }
      return;
    }
    if (cur == 0) {
      if (total > 0) {
        this.putDaibiki(total);
      }
    } else if (total != prev.total && !(custom && sig == prev.sig)) {
      // 明細は同じで端数などの再計算だけのときは、手で変えた代引金額を残す
      this.putDaibiki(total);
      if (custom && cur != total) {
        this.usrsrv.toastWar('合計金額が変わったので、代引金額を合計金額に直しました。元の代引金額は ' + cur.toLocaleString()
          + '円で、合計金額と違っていました。必要なら「追加情報」の代引金額を入れ直してください');
      }
    }
  }

  /** 代引金額を手で変えた。空（0）にしたら、代引の配送方法なら合計金額に戻す */
  changeDaibiki(): void {
    const s = String(this.ctl.daibiki.value ?? '').normalize('NFKC').replace(/[,円¥\\\s]/g, '');
    if (s != '' && !/^\d+$/.test(s)) {
      this.usrsrv.toastWar('代引金額は数字で入れてください');
    }
    const v = /^\d+$/.test(s) ? Number(s) : 0;
    const total = Math.max(0, Number(this.ctl.total.value) || 0);
    if (v > 0) {
      this.putDaibiki(v);
    } else if (this.okrsrv.isDaibiki(this.ctl.hcode.value) && !this.henpin && total > 0) {
      this.putDaibiki(total);
    } else {
      this.ctl.daibiki.setValue(null);
      this.ctl.daibzei.setValue(null);
    }
  }

  selBetsu(value: string) {
    if (value == "2") {
      console.log(this.form.get('nadr'));
      this.ctl.nadr.setValue('');
      this.ctl.nadr.enable();
      this.ctl.buntype.setValue(this.jmisrv.tntype);
    } else {
      this.ctl.nadr.setValue(+value);
      this.ctl.nadr.disable();
      this.ctl.buntype.setValue(this.jmisrv.ntype);
      this.changeEda(+value);
    }
  }

  selIrai(value: string) {
    if (value == " ") {
      this.ctl.iadr.reset();
      this.ctl.iadr.disable();
      this.changeIadr(null);
    } else if (value == "2") {
      // console.log(this.form.get('nadr'));
      this.ctl.iadr.setValue('');
      this.ctl.iadr.enable();
      this.changeIadr(null);
    } else {
      this.ctl.iadr.setValue(+value);
      this.ctl.iadr.disable();
      this.changeIadr(+value);
    }
  }

  makeFrmShip(typ: string) {
    // console.log(typ);
    if (this.okrsrv.getHinfo(this.form.value.hcode).numbering && !this.form.value.okurino) {
      this.setOkrno().then(() => {
        this.save().then(() => {
          if (typ == 'BUNTY') {
            let i: number = this.bnssrv.buntype.findIndex(obj => obj.code == this.form.value.buntype);
            if (i > -1) {
              this.dwlsrv.dlKick(this.usrsrv.system.urischema + 'FRM-SHIP_' + this.usrsrv.compid + "-" + this.jmisrv.denno + "-" + this.bnssrv.buntype[i].first + this.bnssrv.buntype[i].saki + this.bnssrv.buntype[i].second + this.bnssrv.buntype[i].sksec + 'S', this.elementRef);
            } else {
              this.usrsrv.toastInf("文書タイプが登録されていません");
            }
          } else {
            this.dwlsrv.dlKick(this.usrsrv.system.urischema + 'FRM-SHIP_' + this.usrsrv.compid + "-" + this.jmisrv.denno + "-" + typ, this.elementRef);
          }
        })
      });
    } else {
      this.save().then(() => {
        if (typ == 'BUNTY') {
          let i: number = this.bnssrv.buntype.findIndex(obj => obj.code == this.form.value.buntype);
          if (i > -1) {
            this.dwlsrv.dlKick(this.usrsrv.system.urischema + 'FRM-SHIP_' + this.usrsrv.compid + "-" + this.jmisrv.denno + "-" + this.bnssrv.buntype[i].first + this.bnssrv.buntype[i].saki + this.bnssrv.buntype[i].second + this.bnssrv.buntype[i].sksec + 'S', this.elementRef);
          } else {
            this.usrsrv.toastInf("文書タイプが登録されていません");
          }
        } else {
          this.dwlsrv.dlKick(this.usrsrv.system.urischema + 'FRM-SHIP_' + this.usrsrv.compid + "-" + this.jmisrv.denno + "-" + typ, this.elementRef);
        }
      })
    }
  }

  /** 帳票（No.33）: 請求書・見積書・納品書・作業指示書・受注票・振込用紙を選んで PDF にする（納品書タイプの帳票が最初に選ばれる） */
  printDen(code?: number) {
    if (!this.jmisrv.denno) {
      return;
    }
    const denno = this.jmisrv.denno;
    // 倉庫へ FAX し終わったら、すぐに伝票を読み直す（大会準備リストなどは受注ステータスが変わる）
    const onFax = () => {
      if (this.jmisrv.denno == denno && this.mode == 3) {
        this.getJyuden(denno);
      }
    };
    const data: DenprintData = { denno, buntype: this.form.getRawValue().buntype ?? null, code, onFax };
    this.dialog.open(DenprintComponent, { width: '600px', maxWidth: '95vw', data });
  }

  /** 出荷指示: 受注一覧（出荷指示）をこの伝票だけで開く（編集中なら先に保存する） */
  async shipOne() {
    if (this.mode == 2 && !(await this.save())) {
      return;
    }
    this.usrsrv.openMst('frmship', String(this.jmisrv.denno));
  }

  /** 伝票備考に、定型文（分類マスタの dmemo）を選んで足す */
  async pickTeikei(): Promise<void> {
    const list = (await this.bunsrv.qryBunrui())['dmemo'] ?? [];
    this.dialog.open<TeikeiComponent, mwI.Sval[], string[]>(TeikeiComponent, { width: '560px', maxWidth: '95vw', data: list })
      .afterClosed().subscribe(lines => {
        if (lines?.length && this.ctl.dmemo.enabled) {
          this.ctl.dmemo.setValue(appendLines(this.ctl.dmemo.value, lines));
          this.ctl.dmemo.markAsDirty();
          this.cdRef.detectChanges();
        }
      });
  }

  getRows(fldnm: JyudenField): number {
    const lines: number = (this.ctl[fldnm].value + '\n').split('\n').length - 1;
    return lines;
  }

  /**
   * キープ表: 倉庫宛 FAX フォルダ（NAS）に保存し、受注ステータスを「キープ表FAX済」にする
   * （倉庫のマクロが印刷し、倉庫のスマホでキープ表の QR を読んで確保数を入れる）
   */
  async makeFrmKeep() {
    if (!this.jmisrv.denno) {
      return;
    }
    this.keepBusy = true;
    this.cdRef.detectChanges();
    try {
      const file = await this.shipsrv.keepFax(this.jmisrv.denno);
      this.keepSuggest = '';
      this.usrsrv.toastSuc('キープ表を倉庫宛FAXフォルダに保存しました（' + file + '）');
      this.getJyuden(this.jmisrv.denno);
    } catch (e) {
      this.usrsrv.toastErr('キープ表を保存できませんでした', (e as Error).message);
      console.log('error makeFrmKeep', e);
    }
    this.keepBusy = false;
    this.cdRef.detectChanges();
  }

  /** 入金残（受注の入金残のビュー。読めていなければ 0） */
  get nyuzan(): number {
    return Number((this.vnyuzan as mwI.Vnyuzan | undefined)?.nyuzan ?? 0);
  }

  /** この受注の入金伝票を入れる（入金伝票の画面を別のタブで開く。受注伝票番号を入れておく） */
  openNyukin() {
    window.open(this.router.createUrlTree(['/frmnyukin'], { queryParams: { jdenno: this.jmisrv.denno } }).toString());
  }

  /** この受注の加工指示（刺繍・プリント）を作る（加工指示の画面を別のタブで開く。受注伝票番号を入れておく） */
  openKako() {
    window.open(this.router.createUrlTree(['/frmkako'], { queryParams: { jdenno: this.jmisrv.denno } }).toString());
  }

  /** 移動を勧める明細の表示（品番と、在庫の一番多い倉庫） */
  moveText(): string {
    return this.moveSuggest.map(c => c.gcode + '（' + c.stores[0].name + ' ' + c.stores[0].pable + '）').join('、');
  }

  /** 保存した受注伝票の在庫不足を調べ、他の倉庫に在庫があれば移動伝票を作るよう促す（保存の前に選んだ行） */
  private async checkMoves(denno: number, rows: ShortRow[]) {
    if (rows.length == 0) {
      return;
    }
    try {
      const list = await this.movsgsrv.candidates(denno, rows);
      if (denno == this.jmisrv.denno) {
        this.moveSuggest = list;
        this.cdRef.detectChanges();
      }
    } catch (e) {
      console.log('error check moves', e);
    }
  }

  /** 在庫不足を他の倉庫から移動する移動伝票を作る（ダイアログで移動元・数量を選ぶ） */
  async openMoves() {
    const denno = this.jmisrv.denno;
    if (!denno) {
      return;
    }
    let list = this.moveSuggest;
    if (list.length == 0) {
      this.moveBusy = true;
      this.cdRef.detectChanges();
      try {
        list = await this.movsgsrv.candidates(denno, this.movsgsrv.shortRows(this.frmArr.getRawValue()));
      } catch (e) {
        this.usrsrv.toastErr('在庫を調べられませんでした', (e as Error).message);
        console.log('error check moves', e);
      }
      this.moveBusy = false;
      this.cdRef.detectChanges();
      if (list.length == 0) {
        this.usrsrv.toastInf('他の倉庫から移動できる在庫不足の明細はありません（受注可能数が数量より少なく、他の倉庫に在庫がある在庫品が対象です。移動伝票を作った明細は除きます）');
        return;
      }
    }
    const data: MovesuggestData = { jdenno: denno, candidates: list };
    this.dialog.open(MovesuggestComponent, { width: '980px', maxWidth: '98vw', data }).afterClosed().subscribe(made => {
      if (made && made.length > 0) {
        this.moveSuggest = [];
        this.cdRef.detectChanges();
      }
    });
  }

  /** 受注可能数が 10 未満の実物の商品（キープ表を送るよう促すため）。保存の前に、入力中の明細から調べる */
  private lowStock(): string[] {
    const mcode = this.form.value.mcode ?? '';
    return (this.frmArr.getRawValue() as { gcode: string; gtext: string; suu: number; pable: number | null }[])
      .filter(r => r.gcode && r.pable != null && Number(r.pable) < 10 && Number(r.suu) > 0 && shipNote(r.gcode, r.gtext ?? '', mcode).check)
      .map(r => r.gcode + '（' + r.pable + '）');
  }

  openOkuri(hcode: string, value: string) {
    window.open(this.okrsrv.getUrl(hcode) + value, '_blank');
  }

  /** 受注伝票の操作ログ（登録・変更・取消・請求計上など）を表示する */
  opelog() {
    if (!this.jmisrv.denno) {
      return;
    }
    const data: OpelogParam = { extype: '1', keycode: String(this.jmisrv.denno), title: '受注伝票 ' + this.jmisrv.denno, table: 'trjyuden' };
    this.dialog.open(OpelogComponent, { width: '900px', maxWidth: '95vw', data: data });
  }

  /** 計上先の請求伝票の送付の進捗を取得する */
  private async getIstatus(idenno: number | null) {
    this.istatus = '';
    if (!idenno || idenno <= 0) {
      return;
    }
    const GetStatus = gql`
      query get_istatus($id: smallint!, $dno: Int!) {
        trseikyu(where: {id: {_eq: $id}, denno: {_eq: $dno}}) {
          sstatus
          del
        }
      }`;
    try {
      const { data } = await firstValueFrom(this.apollo.query<{ trseikyu: { sstatus: number; del: boolean }[] }>({
        query: GetStatus, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid, dno: idenno }
      }));
      const s = (data as { trseikyu: { sstatus: number; del: boolean }[] }).trseikyu[0];
      this.istatus = s ? (s.del ? '取消済' : SSTATUS[s.sstatus] ?? '') : '';
    } catch (error) {
      console.log('error query get_istatus', error);
    }
    this.cdRef.detectChanges();
  }

  test() {
    // this.usrsrv.toastInf(this.form.value.yday);
    // console.log(value);
    // console.log(!this.form.value.sday, this.form.value.sday);
    // console.log(!this.form.value.buntype, this.form.value.buntype);
    // console.log(!this.form.value.hcode, this.form.value.hcode);
    // // this.router.navigate(['/mstmember','3',value]);
    // const url = this.router.createUrlTree(['/mstmember','3',value]);
    // window.open(url.toString(),null,'top=100,left=100');
  }

  onEnter() {
    // 新規登録中（参照登録を含む）は読み込まない。伝票番号の欄からカーソルが外れたとき（blur）に、
    // 伝票番号 0 として読み込み、入力中の内容を消してしまうため
    if (this.mode == 1) {
      return;
    }
    this.jmisrv.denno = this.usrsrv.convNumber(this.jmisrv.denno);
    this.getJyuden(this.jmisrv.denno);
  }

  refresh(): void {
    if (this.mode == 3 || this.mode == 4) {
      this.form.disable();
      this.usrsrv.disableMtbl(this.form);
    } else {
      this.form.enable();
      this.usrsrv.enableMtbl(this.form);
    }
    // 入金済・締め日以前の伝票の変更：金額に関わる項目（受注先・締請求・代引金額・明細の品番・数量・単価など）は変えられない
    const lock = this.mode == 2 ? this.lockReason() : '';
    this.jmisrv.meiLock = lock;
    if (lock) {
      (['torikbn', 'mcode', 'daibiki', 'daibzei'] as JyudenField[]).forEach(f => this.ctl[f].disable());
      if (this.closesrv.isClosed(this.savedUday)) {
        this.ctl.sday.disable();
        this.ctl.uday.disable();
      }
      this.jmeitbl().lockMei();
    }
  }

  get frmArr(): FormArray {
    return this.form.get('mtbl') as FormArray;
  }

  getJyuden(denno: number): void {
    if (this.jmisrv.denno > 0) {
      if (!this.overlayRef.hasAttached()) {
        this.overlayRef.attach(new ComponentPortal(MatSpinner));
      }
      this.jyudenSub?.unsubscribe();
      this.jyudenSub = this.jmisrv.qryJyuden(denno).subscribe(
        result => {
          this.form.reset();
          this.jmisrv.trzaiko = [];
          this.idenno = result?.idenno ?? null;
          if (denno != this.shownDenno) {
            this.keepSuggest = '';
            this.moveSuggest = [];
          }
          this.shownDenno = denno;
          this.jdstatus = result?.jdstatus ?? '';
          this.henpin = result?.denku == 2;
          if (this.jdstatus == JDST.KEEP_CHANGED) {
            this.keepSuggest = 'キープ表のFAX後に明細が変わりました。キープ表を送り直してください';
          }
          this.getIstatus(this.idenno);
          if (result == null) {
            this.usrsrv.toastInf("受注伝票番号" + denno + "は登録されていません");
            history.replaceState('', '', './frmsales');
          } else {
            let jyuden: mwI.Trjyuden = result;
            if (jyuden.nadr > 1) {
              this.ctl.nsaki.setValue("2");
            } else {
              this.ctl.nsaki.setValue(jyuden.nadr.toString());
            }
            if (jyuden.iadr == null) {
              this.ctl.isaki.setValue(" ");
            } else if (jyuden.iadr > 1) {
              this.ctl.isaki.setValue("2");
            } else {
              this.ctl.isaki.setValue(jyuden.nadr.toString());
            }
            this.form.patchValue(jyuden);
            this.jmeitbl().setJyumei(jyuden);
            this.usrsrv.setTmstmp(jyuden);
            this.jmisrv.denno = denno;
			this.vnyuzan = jyuden.vnyuzan;
            this.paid = false;
            this.jmisrv.isPaid(denno).then(p => {
              if (this.jmisrv.denno == denno && this.paid != p) {
                this.paid = p;
                this.refresh();
                this.cdRef.detectChanges();
              }
            });
            this.savedUday = (jyuden.uday as unknown as string | null) ?? null;
            this.savedTotal = Number(jyuden.total) || 0;
            this.getMember(jyuden.mcode, false);
            if (jyuden.del == true) {
              this.mode = 4;
            } else {
              this.mode = 3;
            }
            history.replaceState('', '', './frmsales/' + this.mode + '/' + this.jmisrv.denno);
          }
          this.refresh();
          this.overlayRef.detach();
          if (result != null && this.copyFrom == denno) {
            this.copyFrom = 0;
            this.copyAsNew();
          }
        }, error => {
          console.log('error query GetJyuden', error);
          this.usrsrv.toastInf("受注伝票読込エラー");
          this.form.reset();
          history.replaceState('', '', './frmsales');
          this.overlayRef.detach();
        }
      );
    } else {
      this.form.reset();
      this.jmeitbl().frmArr.clear();
      this.jmeitbl().addRows(1);
      this.overlayRef.detach();
    }
    this.cdRef.detectChanges();
  }

  mcdHelp(fldnm: JyudenField): void {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    dialogConfig.panelClass = 'full-screen-modal';
    let dialogRef = this.dialog.open(McdhelpComponent, dialogConfig);

    dialogRef.afterClosed().subscribe(
      data => {
        if (typeof data != 'undefined') {
          this.ctl[fldnm].setValue(data.mcode);
          this.ctl[fldnm].markAsDirty();
          // 受注先は、手で入れたときと同じく顧客を読み込み、空の請求先・納品先にも入れる
          if (fldnm == 'mcode') {
            this.changeMcd();
          }
        }
      }
    );
  }

  dennoHelp(flg?: boolean) {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    dialogConfig.panelClass = 'full-screen-modal';
    if (flg) {
      dialogConfig.data = {
        mcode: this.form.value.ncode,
        mcdfld: 'ncode'
      };
    }
    let dialogRef = this.dialog.open(JdnohelpComponent, dialogConfig);
    dialogRef.afterClosed().subscribe(
      data => {
        if (typeof data != 'undefined') {
          if (flg) {
            this.ctl.dokono.setValue(data.denno);
            this.ctl.okurino.setValue(data.okurino);
          } else {
            this.jmisrv.denno = data.denno;
            this.getJyuden(this.jmisrv.denno);
          }
        }
      }
    );

  }
  changeMcd() {
    let lcmcode: string = "";
    if (this.form.value.mcode != null) {
      lcmcode = this.usrsrv.convUpper(this.form.value.mcode);
    } else {
      lcmcode = "";
    }
    this.getMember(lcmcode, true);	
    this.ctl.mcode.setValue(lcmcode);
    // 請求先・納品先が空なら受注先と同じにする（空文字も空とみなす）
    if (!this.form.value.scde) {
      this.ctl.scde.setValue(lcmcode);
    }
    if (!this.form.value.ncode) {
      this.ctl.ncode.setValue(lcmcode);
    }
	// console.log(this.form.value);
  }

  /**
   * 納品先の枝番から住所を出す。setMemo が true のときは住所マスタの納品書・出荷指示書・送り状備考も入れる。
   * 伝票を読み込んだとき（getMember の flg=false）は false にして、伝票に保存した備考を上書きしない（No.35）
   */
  changeEda(eda: string | number | null, setMemo: boolean = true) { // 入力欄からは文字列が渡される
    if (eda !== null) {
      let i: number = this.memsrv.adrs.findIndex(obj => obj.eda == eda);
      if (i > -1) {
        this.ctl.nadr.setErrors(null);
        const adr = this.memsrv.adrs[i];
        if (setMemo) {
          this.ctl.nmemo.setValue(adr.nmemo);
          this.ctl.smemo.setValue(adr.smemo);
          this.ctl.omemo.setValue(adr.omemo);
        }
		// console.log('changeeda',adr.street ,adr.extend,(adr.extend ?? ''));
        this.jmisrv.address = adr.zip + '\n' + adr.region + adr.local + '\n' + (adr.street ?? '') + '\n' + (adr.extend ?? '') + (adr.extend2 ?? '') + '\n' + adr.adrname + '\n' + adr.tel;
      } else {
        this.usrsrv.toastInf("別納品先枝番" + eda + "は登録されていません");
        this.ctl.nadr.setErrors({ 'incorrect': true });
      }
    }
  }

  /**
   * 出荷日を入れたら、売上日を出荷日に、都度（締請求でない）の入金予定日を出荷日の 1 か月後（土日・休日なら翌稼働日）にする（No.8・32）。
   * 締め日以前で売上日を変えられないときは何もしない
   */
  changeSday() {
    const v = this.ctl.sday.value;
    const sday = v ? new Date(v) : null;
    if (!sday || isNaN(sday.getTime()) || this.ctl.uday.disabled) {
      return;
    }
    this.ctl.uday.setValue(sday);
    this.ctl.uday.markAsDirty();
    if (!this.ctl.torikbn.value && this.ctl.nday.enabled) {
      this.ctl.nday.setValue(this.usrsrv.getNextMonth(new Date(sday)));
      this.ctl.nday.markAsDirty();
    }
  }

  changeIadr(eda: string | number | null) {
    if (eda !== null) {
      let i: number = this.memsrv.adrs.findIndex(obj => obj.eda == eda);
      if (i > -1) {
        this.ctl.iadr.setErrors(null);
        const adr = this.memsrv.adrs[i];
        this.jmisrv.iaddress = adr.zip + '\n' + adr.region + adr.local + '\n' + (adr.street ?? '') + '\n' + (adr.extend ?? '') + (adr.extend2 ?? '') + '\n' + adr.adrname + '\n' + adr.tel;
      } else {
        this.usrsrv.toastInf("依頼主枝番" + eda + "は登録されていません");
        this.ctl.iadr.setErrors({ 'incorrect': true });
      }
    } else {
      this.jmisrv.iaddress = "";
    }
  }
  async setOkrno() {
    // Amazon は過去に使った送り状番号を飛ばす
    const okrno: string = await this.okrsrv.nextOkurino(this.form.value.hcode, this.form.value.mcode, this.jmisrv.denno);
    this.ctl.okurino.setValue(okrno);
  }

  getMember(mcode: string, flg: boolean) {//flg:true⇒画面変更時、false⇒受注伝票読込時
    this.memberSub?.unsubscribe();
    this.memberSub = this.apollo.watchQuery<MemberResult>({
      query: Query.GetMember,
      variables: {
        id: this.usrsrv.compid,
        mcode: mcode
      },
    })
      .valueChanges
      .subscribe(({ data }) => {
        if (!data) {
          return;
        }
        const msmember = (data as MemberResult).msmember_by_pk;
        if (msmember == null) {
          this.usrsrv.toastInf("顧客コード" + mcode + "は登録されていません");
        } else {
          let member: mwI.Member = msmember;
          if (flg) {
            // console.log(member, member.gadr);
            this.form.patchValue(member);
            this.ctl.nsaki.setValue(member.gadr);
            if (member.gadr == "0" || member.gadr == "1") {
              this.ctl.nadr.setValue(member.gadr);
              this.ctl.buntype.setValue(member.ntype);
            } else if (member.gadr == "2") {
              this.ctl.buntype.setValue(member.tntype);
            }
            let i: number = this.okrsrv.hokuri.findIndex(obj => obj.code == member.hcode);
            if (i > -1) {
              // console.log(this.okrsrv.hokuri[i].hscode, member.htime);
              let k: number = this.okrsrv.hktime.findIndex(obj => obj.hscode == this.okrsrv.hokuri[i].hscode && obj.bunrui == member.htime);
              if (k > -1) {
                this.ctl.htime.setValue(this.okrsrv.hktime[k].code);
              }
            }
          }
          this.jmisrv.mtax = member.mtax;
          this.jmisrv.tankakbn = member.tankakbn;
          this.jmisrv.sptnkbn = member.sptnkbn ?? "";
          this.jmisrv.ntype = member.ntype;
          this.jmisrv.tntype = member.tntype;
          let msmadrs: mwI.Adrs[] = member.msmadrs;
          this.memsrv.mcode = mcode;
          this.memsrv.edas = [];
          this.memsrv.adrs = [];
		  this.jmisrv.dmemo = member.dmemo;
          // 伝票を読み込んだとき（flg=false）は、伝票に保存した備考を消さない（No.35）
          if (flg) {
            this.ctl.dmemo.setValue("");
          }
          this.nskVal = [];
          this.nskVal.push({ value: "0", viewval: "基本住所" });
          for (let j = 0; j < msmadrs.length; j++) {
            this.memsrv.adrs.push(msmadrs[j]);
            if (msmadrs[j].eda == 1) {
              this.nskVal.push({ value: "1", viewval: "その他住所" });
            }
            if (msmadrs[j].eda > 1) {
              this.memsrv.edas.push({
                eda: msmadrs[j].eda,
                zip: msmadrs[j].zip,
                region: msmadrs[j].region,
                local: msmadrs[j].local,
                street: msmadrs[j].street,
                extend: msmadrs[j].extend,
                extend2: msmadrs[j].extend2,
                adrname: msmadrs[j].adrname,
                tel: this.usrsrv.setTel(msmadrs[j].tel, msmadrs[j].tel2, msmadrs[j].tel3, msmadrs[j].fax)
              });
            }
          }
          this.nskVal.push({ value: "2", viewval: "別納" });
          this.iskVal = this.nskVal.concat();
          this.iskVal.unshift({ value: " ", viewval: "通常依頼主" });
          // console.log("getMember changeeda call",this.form.value);
          this.changeEda(this.form.value.nadr, flg);
          this.cdRef.detectChanges();
        }
      }, (error) => {
        console.log('error query get_member', error);
      });
  }

  diaBetsu(adrnm: JyudenField): void {
    let ncd: string = this.form.value.ncode;
    let flg: boolean = false;
    if (this.mode < 3) {
      flg = true;
    }
    if (this.checkMcode(ncd)) {
      let dialogConfig = new MatDialogConfig();
      dialogConfig.autoFocus = true;
      dialogConfig.data = {
        mcode: ncd + ' ' + this.memsrv.getMcdtxt(ncd),
        // mode: this.mode,
        eda: this.form.value.nadr,
        flg: flg
      };
      // console.log(dialogConfig.data);
      let dialogRef = this.dialog.open(AdredaComponent, dialogConfig);
      dialogRef.afterClosed().subscribe(
        data => {
          // console.log(data);
          if (typeof data != 'undefined' && this.mode != 3) {

            this.ctl[adrnm].setValue(data);
            if (adrnm === 'nadr') {
              this.changeEda(data);
            } else {
              this.changeIadr(data);
            }
          }
        }
      );
    }
  }

  checkMcode(mcode: number | string): boolean {
    let flg: boolean;
    let i: number = this.memsrv.membs.findIndex(obj => obj.mcode == mcode);
    if (i > -1) {
      flg = true;
    } else {
      flg = false;
    }
    return flg;
  }

  modeToCre(): void {
    // 照会していた伝票の読み込み・顧客の読み込みが後から届いて、新規の画面に書き戻さないようにする
    this.jyudenSub?.unsubscribe();
    this.memberSub?.unsubscribe();
    this.dbkBusy = true;
    this.mode = 1;
    this.form.reset();
    this.jmisrv.denno = 0;
    this.idenno = null;
    this.istatus = '';
    this.jdstatus = '';
    this.henpin = false;
    this.keepSuggest = '';
    this.moveSuggest = [];
    this.vnyuzan = { denno: 0, nyuzan: 0 };
    this.paid = false;
    this.savedUday = null;
    // 照会していた伝票の納品先住所・依頼主住所・顧客マスタの伝票備考・登録日時などは、form の外に持っているので form.reset() では消えない
    this.jmisrv.address = '';
    this.jmisrv.iaddress = '';
    this.jmisrv.dmemo = '';
    this.jmisrv.trzaiko = [];
    this.usrsrv.setTmstmp({ created_at: '', created_by: '', updated_at: '', updated_by: '' });
    this.ctl.tcode.setValue(this.usrsrv.staff.code);
    this.ctl.day.setValue(new Date());
    this.ctl.yday.setValue(this.usrsrv.getNextday(new Date()));
    // this.form.get('scode').setValue(this.usrsrv.staff.scode);
    this.ctl.skbn.setValue("0");
    this.jmeitbl().frmArr.clear();
	this.jmisrv.isSaving = false;
    this.refresh();
    this.jmeitbl().addRows(1);
    this.startDaibiki(0);
  }

  /**
   * 参照登録（③）：表示中の伝票を元に、新しい受注伝票を作る。
   * 受注先・納品先・明細などはそのまま写し、受付日は今日、出荷予定日は次の稼働日にする。
   * 出荷日・売上日・入金予定日・配送希望日・送り状番号・受注先発注番号・同梱伝票、明細の在庫区分・発注/移動の伝票番号は空にする
   */
  copyAsNew(): void {
    const src = this.jmisrv.denno;
    if (!src || this.mode != 3) {
      return;
    }
    this.jyudenSub?.unsubscribe();
    this.dbkBusy = true;
    this.mode = 1;
    this.jmisrv.denno = 0;
    this.idenno = null;
    this.istatus = '';
    this.jdstatus = '';
    this.henpin = false;
    this.keepSuggest = '';
    this.moveSuggest = [];
    this.vnyuzan = { denno: 0, nyuzan: 0 };
    this.paid = false;
    this.savedUday = null;
    // 元の伝票の登録日時・登録者などは出さない
    this.usrsrv.setTmstmp({ created_at: '', created_by: '', updated_at: '', updated_by: '' });
    // 元の伝票の在庫の取り消し分（変更の保存で使う）は、新規では使わない
    this.jmisrv.trzaiko = [];
    this.jmisrv.isSaving = false;
    this.refresh();
    this.form.patchValue({
      tcode: this.usrsrv.staff.code,
      day: new Date(),
      yday: this.usrsrv.getNextday(new Date()),
      sday: null, uday: null, nday: null, hday: null, okurino: null, cusden: null, dokono: null
    });
    this.startDaibiki(this.savedTotal);
    const tbl = this.jmeitbl();
    this.frmArr.controls.forEach((c, i) => {
      c.patchValue({ spec: null, spdet: null, sday: null });
      // 在庫区分は今の受注可能数で決め直す
      const r = c.getRawValue();
      tbl.setPable(i, r.gcode, r.msgzais ?? []);
    });
    // 加工マスタ（商品グループ・顧客）がある明細は、在庫種別を刺繍依頼・プリントにする
    tbl.setKakoSpecs().then(() => this.cdRef.detectChanges());
    tbl.refresh();
    this.form.markAsDirty();
    history.replaceState('', '', './frmsales/1');
    this.usrsrv.toastInf('受注伝票' + src + 'を元に新しい伝票を作りました。内容を確かめて保存してください');
    this.cdRef.detectChanges();
  }

  modeToUpd(): void {
    if (this.idenno) {
      this.usrsrv.toastWar('受注伝票' + this.jmisrv.denno + 'は請求済（請求伝票' + this.idenno + '）のため編集できません');
      return;
    }
    this.dbkBusy = true;
    this.mode = 2;
	this.jmisrv.isSaving = false;
    this.refresh();
    this.startDaibiki(this.savedTotal);
    if (this.jmisrv.meiLock) {
      this.usrsrv.toastInf(this.jmisrv.meiLock + 'の伝票です。金額に関わる項目（明細の品番・数量・単価、行の追加・削除など）は変えられません');
    }
    history.replaceState('', '', './frmsales/' + this.mode + '/' + this.jmisrv.denno);
  }

  modeToDel(flg: boolean, mode: number): void {
    let lctxt: string = (flg ? '取消' : '取消を戻すこと');
    if (this.idenno) {
      this.usrsrv.toastWar('受注伝票' + this.jmisrv.denno + 'は請求済（請求伝票' + this.idenno + '）のため' + lctxt + 'ができません');
      return;
    }
    if (window.confirm('受注伝票' + this.jmisrv.denno + (flg ? ' を取り消しますか？' : ' の取消を戻しますか？'))) {
      this.jmisrv.delJyuden(this.jmisrv.denno, flg);
      this.mode = mode;
      this.refresh();
      history.replaceState('', '', './frmsales/' + this.mode + '/' + this.jmisrv.denno);
    }
  }

  cancel(): void {
    if (this.usrsrv.confirmCan(this.shouldConfirmOnBeforeunload())) {
      this.mode = 3;
      this.getJyuden(this.jmisrv.denno);
      this.refresh();
      this.form.markAsPristine();
      history.replaceState('', '', './frmsales/' + this.mode + '/' + this.jmisrv.denno);
    }
  }
  getInvalid(): string {
    let tooltip: string = "";
    const ctrls0 = this.form.controls;
    for (const name in ctrls0) {
      if (name == 'yday') {

        if (ctrls0[name].errors?.matDatepickerFilter) {
          ctrls0[name].setErrors(null);
        }
      }
      if (ctrls0[name].invalid) {
        if (name == 'mtbl') {
          for (let i = 0; i < this.frmArr.length; i++) {
            const ctrls = (this.frmArr.at(i) as FormGroup).controls;
            for (const nam in ctrls) {
              if (ctrls[nam].invalid) {
                tooltip += this.usrsrv.getColtxt('trjyumei', nam) + '⇒' + this.usrsrv.getValiderr(ctrls[nam].errors) + '\n';
              }
            }
          }

        } else {
          // console.log(name);  
          tooltip += this.usrsrv.getColtxt('trjyuden', name) + '⇒' + this.usrsrv.getValiderr(ctrls0[name].errors) + '\n';
        }
      }
    }
    // console.log(tooltip,this.form.invalid);
    return tooltip;
  }

  /** 保存ボタンを押せるか（明細の空の行だけが原因のエラーなら押せる。保存の前にその行を消す） */
  canSave(): boolean {
    return validIgnoringEmpty(this.form);
  }

  /** 受発注の明細から発注伝票を作る。作れなかったときはメッセージを出して undefined（保存しない） */
  private async makeOrders(jdenno: number): Promise<AutoOrders | undefined> {
    try {
      return await this.jmeitbl().makeOrders(jdenno);
    } catch (e) {
      this.jmisrv.isSaving = false;
      this.usrsrv.toastErr('発注伝票を作れませんでした', (e as Error).message);
      console.log('error makeOrders', e);
      return undefined;
    }
  }

  /** 保存のメッセージに足す、作った発注伝票 */
  private ordersText(o: AutoOrders): string {
    return o.made.length == 0 ? '' : '。発注伝票 ' + o.made.map(m => m.denno + '（仕入先 ' + m.vcode + '）').join('、') + ' を作りました';
  }

  async save(): Promise<boolean> {
    // 配送希望日が出荷日（無ければ出荷予定日）より前なら、間に合わないので保存しない
    const dayOf = (f: JyudenField): string => {
      const v = this.ctl[f].value;
      const s = v ? this.usrsrv.formatDate(v) : '';
      return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
    };
    const hday = dayOf('hday');
    const sday = dayOf('sday');
    const ship = sday || dayOf('yday');
    if (hday && ship && hday < ship) {
      this.usrsrv.toastErr('配送希望日に間に合いません',
        '配送希望日（' + hday + '）が' + (sday ? '出荷日' : '出荷予定日') + '（' + ship + '）より前です');
      return false;
    }
    if (dropEmptyMei(this.form.get('mtbl') as FormArray)) {
      this.jmeitbl().refresh();
    }
	this.jmisrv.isSaving = true;
    // console.log(Boolean(this.usrsrv.editFrmval(this.form, 'torikbn')), this.usrsrv.editFrmval(this.form, 'iadr'),);
    // console.log(this.form.get('iadr'), this.usrsrv.editFrmval(this.form, 'iadr'));
    let jyuden: JyudenSet = {
      torikbn: Boolean(this.usrsrv.editFrmval(this.form, 'torikbn')),
      updated_at: new Date(),
      updated_by: this.usrsrv.staff.code,
      mcode: this.usrsrv.editFrmval(this.form, 'mcode'),
      scde: this.usrsrv.editFrmval(this.form, 'scde'),
      ncode: this.usrsrv.editFrmval(this.form, 'ncode'),
      nadr: +this.usrsrv.editFrmval(this.form, 'nadr'),
      buntype: this.usrsrv.editFrmval(this.form, 'buntype'),
      day: this.usrsrv.editFrmday(this.form, 'day'),
      yday: this.usrsrv.editFrmday(this.form, 'yday'),
      sday: this.usrsrv.editFrmday(this.form, 'sday'),
      uday: this.usrsrv.editFrmday(this.form, 'uday'),
      nday: this.usrsrv.editFrmday(this.form, 'nday'),
      tcode: this.usrsrv.editFrmval(this.form, 'tcode'),
      scode: this.usrsrv.editFrmval(this.form, 'scode'),
      skbn: this.usrsrv.editFrmval(this.form, 'skbn'),
      jcode: this.usrsrv.editFrmval(this.form, 'jcode'),
      pcode: this.usrsrv.editFrmval(this.form, 'pcode'),
      hcode: this.usrsrv.editFrmval(this.form, 'hcode'),
      hday: this.usrsrv.editFrmday(this.form, 'hday'),
      htime: this.usrsrv.editFrmval(this.form, 'htime'),
      okurisuu: this.usrsrv.editFrmval(this.form, 'okurisuu'),
      okurino: this.usrsrv.editFrmval(this.form, 'okurino'),
      dmemo: this.usrsrv.editFrmval(this.form, 'dmemo'),
      nmemo: this.usrsrv.editFrmval(this.form, 'nmemo'),
      omemo: this.usrsrv.editFrmval(this.form, 'omemo'),
      smemo: this.usrsrv.editFrmval(this.form, 'smemo'),
      cusden: this.usrsrv.editFrmval(this.form, 'cusden'),
      ryoate: this.usrsrv.editFrmval(this.form, 'ryoate'),
      daibiki: this.usrsrv.editFrmval(this.form, 'daibiki'),
      daibzei: this.usrsrv.editFrmval(this.form, 'daibzei'),
      daibunrui: this.usrsrv.editFrmval(this.form, 'daibunrui'),
      chubunrui: this.usrsrv.editFrmval(this.form, 'chubunrui'),
      shobunrui: this.usrsrv.editFrmval(this.form, 'shobunrui'),
      tcode1: this.usrsrv.editFrmval(this.form, 'tcode1'),
      gtotalzn: this.usrsrv.editFrmval(this.form, 'gtotalzn'),
      soryozn: this.usrsrv.editFrmval(this.form, 'soryozn'),
      tesuzn: this.usrsrv.editFrmval(this.form, 'tesuzn'),
      nebikizn: this.usrsrv.editFrmval(this.form, 'nebikizn'),
      taxtotal: this.usrsrv.editFrmval(this.form, 'taxtotal'),
      total: this.usrsrv.editFrmval(this.form, 'total'),
      genka: this.usrsrv.editFrmval(this.form, 'genka'),
      hgenka: this.usrsrv.editFrmval(this.form, 'hgenka'),
      egenka: this.usrsrv.editFrmval(this.form, 'egenka'),
      iadr: +this.usrsrv.editFrmval(this.form, 'iadr'),
      total8: this.usrsrv.editFrmval(this.form, 'total8'),
      total10: this.usrsrv.editFrmval(this.form, 'total10'),
      dokono: this.usrsrv.editFrmval(this.form, 'dokono'),
      eidome: this.usrsrv.editFrmval(this.form, 'eidome'),
      eicode: this.usrsrv.editFrmval(this.form, 'eicode'),
      bcode: this.usrsrv.editFrmval(this.form, 'bcode'),
      bkcode: this.usrsrv.editFrmval(this.form, 'bkcode'),
      // 保存したら受注登録にする（出荷指示フォルダ作成後に直したときは、作り直し〈差替分〉の対象に戻る）
      jdstatus: JDST.TOROKU,
      del: false
    }
    console.log('save jyuden',jyuden);
    // 受注可能数が 10 未満の商品（保存後にキープ表を促す）。保存すると明細を読み直すので、先に調べる
    const low = this.lowStock();
    // 出荷倉庫の在庫が足りない明細（保存のあとに他の倉庫の在庫を調べ、移動伝票を促す）
    const shorts = this.movsgsrv.shortRows(this.frmArr.getRawValue());
    const suggest = (st: string) => {
      this.shownDenno = this.jmisrv.denno;
      this.checkMoves(this.jmisrv.denno, shorts);
      if (st == JDST.KEEP_CHANGED) {
        this.keepSuggest = 'キープ表のFAX後に明細が変わりました。キープ表を送り直してください';
      } else if (st == JDST.TOROKU && low.length > 0) {
        this.keepSuggest = '受注可能数が 10 未満の商品があります：' + low.join('、') + '。キープ表を倉庫へ送ってください';
      } else {
        this.keepSuggest = '';
      }
    };
    if (this.mode == 2) {
      // キープ表の段階では、明細の追加・削除や数量の増減があれば「キープ表FAX後の変更」、無ければそのまま
      jyuden.jdstatus = await this.shipsrv.statusOnSave(this.jmisrv.denno, this.jdstatus,
        (this.frmArr.getRawValue() as { gcode: string; suu: number }[]).map(r => ({ gcode: r.gcode, suu: Number(r.suu) })));
    }
    if (this.mode == 2) {
      // 受発注の明細でまだ発注していないものから、発注伝票を作る（受注伝票と同じ処理で保存する）
      const orders = await this.makeOrders(this.jmisrv.denno);
      if (!orders) {
        return false;
      }
      return new Promise(resolve => {
        // let jyumei=this.jmeitbl.get_jyumei(this.jmisrv.denno);
        this.jmeitbl().editJyumei(this.jmisrv.denno);
        let jyumei = this.jmisrv.trjyumei;
        let jyumzai = this.jmisrv.trjmzai;
        console.log('save変更',jyumzai);
        this.jmisrv.updJyuden(this.jmisrv.denno, { ...jyuden }, jyumei, jyumzai, orders)
          .then(result => {
            this.usrsrv.toastSuc('受注伝票' + this.jmisrv.denno + 'の変更を保存しました' + this.ordersText(orders));
            //  zaiko更新処理 (読込時分マイナス)
            this.jmisrv.trzaiko.forEach(e => {
              this.jmisrv.updZaiko(e);
            });
            //  zaiko更新処理 (通常分プラス)
            if (jyuden.skbn != "1") {
              this.jmisrv.zaikoNew.forEach(z => this.jmisrv.updZaiko(z));
            }
            suggest(jyuden.jdstatus);
            this.form.markAsPristine();
            this.cancel();
            return resolve(true);
			this.jmisrv.isSaving = false;
          }).catch(error => {
            this.jmeitbl().undoOrders(orders);
            this.usrsrv.toastErr('データベースエラー', '受注伝票' + this.jmisrv.denno + 'の変更保存ができませんでした');
            console.log('error update_jyuen', error);
            return resolve(false);
			this.jmisrv.isSaving = false;
          });
      });
    } else if (this.mode == 1) {//新規登録
      // console.log('save新規',this.jmisrv.trjmzai);
	
      this.jmisrv.denno = await this.jmisrv.getDenno();
      const orders = await this.makeOrders(this.jmisrv.denno);
      if (!orders) {
        return false;
      }
      return new Promise(resolve => {
        this.jmeitbl().editJyumei(this.jmisrv.denno);
        const jyumei = this.jmisrv.trjyumei;
        let jyumzai = this.jmisrv.trjmzai;
        const trjyuden: JyudenNew[] = [{
          ...{
            id: this.usrsrv.compid,
            denno: this.jmisrv.denno,
            created_at: new Date(),
            created_by: this.usrsrv.staff.code,
            // jdstatus: this.jmisrv.getJdsta(jyumei)
          }
          , ...jyuden,
        }]
        // console.log(trjyuden, jyumei);
        this.jmisrv.insJyuden(trjyuden, jyumei, jyumzai, orders)
          .then(result => {
            // console.log('insert_trjyu', result);
            this.usrsrv.toastSuc('受注伝票' + this.jmisrv.denno + 'を新規登録しました' + this.ordersText(orders));
            //  zaiko更新処理 　新規
            if (jyuden.skbn != "1") {
              this.jmisrv.zaikoNew.forEach(z => this.jmisrv.updZaiko(z));
            }
            // 受注可能数が少ない商品があれば、キープ表を送るよう促す（NAS への保存はボタンを押してから）
            suggest(JDST.TOROKU);
            this.form.markAsPristine();
            this.cancel();
            return resolve(true);
			this.jmisrv.isSaving = false;
          }).catch(error => {
            this.jmeitbl().undoOrders(orders);
            this.usrsrv.toastErr('データベースエラー', '受注伝票の新規登録ができませんでした');
            console.log('error insert_jyuden', error);
            return resolve(false);
			this.jmisrv.isSaving = false; 
          });
      });
    } else {//照会
      return new Promise(resolve => { return resolve(true); })
    }
  }

}
