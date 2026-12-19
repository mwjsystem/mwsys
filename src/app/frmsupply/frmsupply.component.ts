import { Component, OnInit, AfterViewInit, ElementRef, ViewEncapsulation, ChangeDetectionStrategy, ChangeDetectorRef, viewChild, inject } from '@angular/core';
import { FormGroup, FormBuilder, FormControl, FormArray, Validators, AbstractControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { dropEmptyMei, validIgnoringEmpty } from '../share/mei-row';
import { Title } from '@angular/platform-browser';
import { Router, ActivatedRoute, ParamMap } from '@angular/router';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { MatSpinner } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogConfig } from "@angular/material/dialog";
import { VcdhelpComponent } from './../share/vcdhelp/vcdhelp.component';
import { HdnohelpComponent } from './../share/hdnohelp/hdnohelp.component';
import { HmeitblComponent } from './hmeitbl.component';
import { BeforeunloadBase } from '../beforeunload-base';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
import { StaffService } from './../services/staff.service';
import { StoreService } from './../services/store.service';
import { VendsService } from './../mstvendor/vends.service';
import { HatmeiService, HatdenSet, HatdenNew, HatuZaiko, EXTYPE_HATDEN } from './hatmei.service';
import { NyuhikService } from './../services/nyuhik.service';
import { HatprintComponent, HatprintData } from './hatprint.component';
import { FAX_EMPTY, FAX_STEPS, FaxStatus, FaxStep } from './hat-forms';
import { OpelogComponent, OpelogParam } from './../share/opelog/opelog.component';
import { filter } from 'rxjs/operators';
import { firstValueFrom } from 'rxjs';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { MatSuffix, MatFormField, MatLabel, MatInput } from '@angular/material/input';
import { MatCard, MatCardHeader, MatCardTitle, MatCardContent } from '@angular/material/card';
import { TmstmpComponent } from '../core/tmstmp/tmstmp.component';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { TabDirective } from '../core/directives/tabidx/tab.directive';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatSelect, MatOption } from '@angular/material/select';
import { DecimalPipe } from '@angular/common';
import { JdatePipe } from '../core/pipes/jdate.pipe';
import { VcdtxtPipe } from '../core/pipes/vcdtxt.pipe';
import { ModetxtPipe } from '../core/pipes/modetxt.pipe';

/** 発注入力フォーム の項目名（明細の mtbl は除く） */
type SupplyField = 'vcode' | 'day' | 'scode' | 'tcode' | 'autoproc' | 'mtax' | 'currency' | 'dmemo' | 'inmemo' | 'gtotal' | 'tax' | 'total';

@Component({
    selector: 'app-frmsupply',
    templateUrl: './frmsupply.component.html',
    styleUrls: ['./../app.component.scss'],
    styles: [`
      .faxflow { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin: 0 12px; }
      .faxstep { height: auto; min-height: 32px; padding: 2px 10px; }
      .faxstep.done { background: #e8f5e9; border-color: #2e7d32; color: #1b5e20; }
      .faxat { font-size: 11px; margin-left: 6px; color: #333333; }
      .faxarrow { color: #888888; }
    `],
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '(window:beforeunload)': 'beforeUnload($event)'
    },
    imports: [MatToolbar, MatButton, MatIcon, MatTooltip, FormsModule, MatIconButton, MatSuffix, ReactiveFormsModule, MatCard, MatCardHeader, MatCardTitle, TmstmpComponent, MatCardContent, MatFormField, MatLabel, MatInput, MatDatepickerInput, TabDirective, MatDatepickerToggle, MatDatepicker, MatCheckbox, MatSelect, MatOption, HmeitblComponent, DecimalPipe, JdatePipe, VcdtxtPipe, ModetxtPipe]
})
export class FrmsupplyComponent extends BeforeunloadBase implements OnInit, AfterViewInit {
  usrsrv = inject(UserService);
  private fb = inject(FormBuilder);
  private title = inject(Title);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private elementRef = inject(ElementRef);
  private dialog = inject(MatDialog);
  bunsrv = inject(BunruiService);
  strsrv = inject(StoreService);
  stfsrv = inject(StaffService);
  hmisrv = inject(HatmeiService);
  private nyuhik = inject(NyuhikService);
  private vensrv = inject(VendsService);
  private overlay = inject(Overlay);
  private cdRef = inject(ChangeDetectorRef);

  readonly hmeitbl = viewChild.required(HmeitblComponent);
  form!: FormGroup;
  /** フォームの項目を名前で取り出す。項目名を型で限定し、存在しない名前はコンパイルで検出する */
  private get ctl(): Record<SupplyField, AbstractControl> {
    return this.form.controls as Record<SupplyField, AbstractControl>;
  }
  denno: number = 0;
  mode: number = 3;
  /** 読み込んだときの発注数の取り消し分（在庫 trzaiko.hatu。変更の保存で引いてから、今の発注数を足す） */
  private oldHatu: HatuZaiko[] = [];
  /** FAX の流れ（① 発注先へFAX・② Refax受領・③ 倉庫へFAX）。手で更新する */
  fax: FaxStatus = { ...FAX_EMPTY };
  readonly faxSteps = FAX_STEPS;
  rows: FormArray = this.fb.array([]);
  overlayRef = this.overlay.create({
    hasBackdrop: true,
    positionStrategy: this.overlay
      .position().global().centerHorizontally().centerVertically()
  });
  constructor() {
    super();
    const title = this.title;

    title.setTitle('発注伝票(MWSystem)');
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      vcode: new FormControl(''),
      day: new FormControl('', Validators.required),
      scode: new FormControl('', Validators.required),
      tcode: new FormControl('', Validators.required),
      autoproc: new FormControl(''),
      mtax: new FormControl(''),
      currency: new FormControl(''),
      dmemo: new FormControl(''),
      inmemo: new FormControl(''),
      gtotal: new FormControl(''),
      tax: new FormControl(''),
      total: new FormControl(''),
      mtbl: this.rows
    });

    this.strsrv.getStore();
    this.bunsrv.getBunrui();

  }

  ngAfterViewInit(): void { //子コンポーネント読み込み後に走る
    // console.log(this.usrsrv);
    this.vensrv.getVendors().then(result => {
      this.route.paramMap.subscribe((params: ParamMap) => {
        if (params.get('mode') === null) {
          this.cancel();
        } else if (Number(params.get('mode')) == 1) {
          this.modeToCre();
          // console.log(params);
          // JSON.parse(localstrage.getItem()); 
          this.route.queryParams.pipe(
            filter(p => Object.keys(p).length !== 0)
          ).subscribe(
            params => {
              Object.keys(params).map(k => {
                if (k == "stkey") {
                  const stra = JSON.parse(localStorage.getItem(params[k]) ?? 'null');
                  this.form.patchValue({ vcode: stra.vcd });
                  this.updVcd(stra.vcd);
                  this.hmeitbl().insRows(stra.mei, true);
                  // console.log(stra.hdno,this.denno);
                  localStorage.removeItem(params[k]);
                }
              })
            }
          )
          this.denno = Number(params.get('denno'));
          this.ctl.tcode.setValue(this.usrsrv.staff?.code);
          this.ctl.autoproc.setValue(true);
        } else {
          this.mode = Number(params.get('mode'));
          if (params.get('denno') !== null) {
            this.denno = Number(params.get('denno'));
            // console.log(this.denno);
            this.getHatden(this.denno);
          }
          this.refresh();
        }
      });
    });
    this.hmisrv.observe.subscribe(flg => {
      this.cdRef.detectChanges();
    });
  }

  getHatden(denno: number): void {
    if (denno > 0) {
      if (!this.overlayRef.hasAttached()) {
        this.overlayRef.attach(new ComponentPortal(MatSpinner));
      }
      this.hmisrv.qryHatden(denno).subscribe(
        result => {
          this.form.reset();
          this.fax = { ...FAX_EMPTY };
          if (result == null) {
            this.usrsrv.toastWar("発注伝票番号" + denno + "は登録されていません");
            history.replaceState('', '', './frmsupply');
          } else {
            let hatden: mwI.Trhatden = result;
            this.form.patchValue(hatden);
            // Hasura の関連 msvendor は 1 件（オブジェクト）で返る。配列の [0] で読むと税区分が空になり、編集しても保存できなかった
            this.form.patchValue([hatden.msvendor].flat()[0] ?? {});
            this.usrsrv.setTmstmp(hatden);
            const f = result as mwI.Trhatden & Partial<FaxStatus>;
            this.fax = { ofax_at: f.ofax_at ?? null, ofax_by: f.ofax_by ?? null, refax_at: f.refax_at ?? null, refax_by: f.refax_by ?? null, sfax_at: f.sfax_at ?? null, sfax_by: f.sfax_by ?? null };
            this.hmisrv.hatmei = hatden.vhatzns;
            this.hmeitbl().setHatmei();
            // 読み込んだときの発注数（変更の保存で、在庫の発注数からいったん引く）
            this.oldHatu = this.hmisrv.hatuOf(hatden.scode, hatden.day as unknown as string, hatden.vhatzns, -1);
            // this.form.patchValue({mtax:this.vensrv.get_vendor(this.form.getRawValue()['vcode'])?.mtax});
            this.denno = denno;
            history.replaceState('', '', './frmsupply/' + this.mode + '/' + this.denno);
          }
          this.refresh();
          this.overlayRef.detach();
        }, error => {
          console.log('error query GetHatden', error);
          this.usrsrv.toastWar("発注伝票番号" + denno + "は登録されていません");
          this.form.reset();
          history.replaceState('', '', './frmsupply');
          this.overlayRef.detach();
        }
      );
    }
    this.cdRef.detectChanges();
  }
  /** 発注伝票の操作ログ（登録・変更。受注伝票から自動で作った発注も含む）を表示する */
  opelog() {
    if (!this.denno) {
      return;
    }
    const data: OpelogParam = { extype: EXTYPE_HATDEN, keycode: String(this.denno), title: '発注伝票 ' + this.denno, table: 'trhatden' };
    this.dialog.open(OpelogComponent, { width: '900px', maxWidth: '95vw', data: data });
  }

  updVcd(value: string): void {
    let vend = this.vensrv.getVendor(value);
    this.form.patchValue({ mtax: vend?.mtax, currency: vend?.currency });
  }
  /** この発注伝票の発注残から仕入伝票を作る（仕入一括登録を別のタブで開く） */
  toSiire() {
    window.open(this.router.createUrlTree(['/frmsiire/bulk'], { queryParams: { hdenno: this.denno } }).toString());
  }

  /** 帳票（発注書・見積り依頼・在庫確認依頼・海外発注書）。A4 の PDF を開く（印刷）・保存する */
  printHat() {
    if (!this.denno) {
      return;
    }
    const data: HatprintData = { denno: this.denno };
    this.dialog.open(HatprintComponent, { width: '640px', maxWidth: '95vw', data });
  }

  /**
   * 削除: 発注伝票・明細を消し、在庫の発注数を戻す。受発注の受注明細は未発注に戻り、発注入荷待ちの受注明細の結び付けを外す。
   * 仕入済の明細がある伝票は削除できない（先に仕入伝票を削除する）。操作ログに「発注削除」が残る。元に戻せない
   */
  async deleteHat() {
    const denno = this.denno;
    if (!denno || this.mode != 3) {
      return;
    }
    let h: mwI.Trhatden | null;
    let siis: number[];
    try {
      // 削除の直前に読み直す（ほかの画面で変わっていても、今の内容で戻す）
      h = await firstValueFrom(this.hmisrv.qryHatden(denno));
      siis = await this.hmisrv.siiOf(denno);
    } catch (e) {
      this.usrsrv.toastErr('データベースエラー', '発注伝票' + denno + 'を読めませんでした');
      console.log('error deleteHat(read)', e);
      return;
    }
    if (!h) {
      this.usrsrv.toastWar('発注伝票番号' + denno + 'は登録されていません');
      return;
    }
    if (siis.length) {
      this.usrsrv.toastWar('発注伝票' + denno + 'は仕入済の明細があるため削除できません（仕入伝票 ' + siis.join('・') + '）。先に仕入伝票を削除してください');
      return;
    }
    const lines = h.vhatzns ?? [];
    const f = h as mwI.Trhatden & Partial<FaxStatus>;
    const notes: string[] = [];
    if (lines.some(l => Number(l.jdenno) > 0)) {
      const js = [...new Set(lines.filter(l => Number(l.jdenno) > 0).map(l => l.jdenno))];
      notes.push('・受注伝票 ' + js.join('・') + ' の受発注から作った発注です。受注伝票の明細は「未発注」に戻ります（受注伝票を保存し直すと、発注伝票がまた作られます）');
    }
    if (f.ofax_at) {
      notes.push('・発注先へ FAX 済です。仕入先への取消の連絡は別に行ってください');
    }
    const msg = '発注伝票' + denno + ' を削除しますか？\n'
      + '仕入先 ' + (this.vensrv.getVendor(String(h.vcode ?? ''))?.name ?? h.vcode ?? '') + '　明細 ' + lines.length + ' 行\n'
      + '在庫の発注数も戻します。削除した伝票は元に戻せません。'
      + (notes.length ? '\n\n' + notes.join('\n') : '');
    if (!window.confirm(msg)) {
      return;
    }
    try {
      const r = await this.hmisrv.delHatden(denno, h);
      this.usrsrv.toastSuc('発注伝票' + denno + 'を削除しました'
        + (r.juhat ? '（受発注の受注明細 ' + r.juhat + ' 行を未発注に戻しました）' : '')
        + (r.links ? '（発注入荷待ちの受注明細 ' + r.links + ' 行の割り当てを外しました）' : ''));
      this.form.reset();
      this.hmeitbl().frmArr.clear();
      this.hmeitbl().refresh();
      this.oldHatu = [];
      this.fax = { ...FAX_EMPTY };
      this.denno = 0;
      this.form.markAsPristine();
      this.refresh();
      history.replaceState('', '', './frmsupply');
    } catch (e) {
      this.usrsrv.toastErr('データベースエラー', '発注伝票' + denno + 'の削除ができませんでした ' + (e as Error).message);
      console.log('error deleteHat', e);
    }
  }

  /** FAX の流れの段階が済か */
  faxDone(step: FaxStep): boolean {
    return !!this.fax[`${step}_at`];
  }

  /** FAX の流れの表示（済んだ日時と担当者） */
  faxText(step: FaxStep): string {
    const at = this.fax[`${step}_at`];
    if (!at) {
      return '';
    }
    const by = this.fax[`${step}_by`];
    const t = new Date(at);
    return (t.getMonth() + 1) + '/' + t.getDate() + ' ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0')
      + (by ? ' ' + (this.stfsrv.getName(by) || by) : '');
  }

  /** FAX の流れの段階を済にする（済のときは取り消す） */
  async toggleFax(step: FaxStep) {
    if (!this.denno || this.mode == 1) {
      return;
    }
    const s = FAX_STEPS.find(e => e.key == step)!;
    const on = !this.faxDone(step);
    if (!on && !confirm(s.no + s.name + ' を取り消しますか？')) {
      return;
    }
    if (on) {
      // 前の段階が済んでいないときは確かめる（順番どおりでなくても入れられる）
      const before = FAX_STEPS.slice(0, FAX_STEPS.indexOf(s)).filter(e => !this.faxDone(e.key));
      if (before.length && !confirm(before.map(e => e.no + e.name).join('・') + ' が済んでいません。' + s.no + s.name + ' を済にしますか？')) {
        return;
      }
    }
    try {
      this.fax = await this.hmisrv.setFax(this.denno, step, on);
      this.usrsrv.toastSuc('発注伝票' + this.denno + '：' + s.no + s.name + (on ? ' 済' : ' を取り消しました'));
    } catch (e) {
      this.usrsrv.toastErr('データベースエラー', s.no + s.name + ' を更新できませんでした');
      console.log('error upd_hatfax', e);
    }
    this.cdRef.detectChanges();
  }

  get frmArr(): FormArray {
    return this.form.get('mtbl') as FormArray;
  }

  vcdHelp(fldnm: SupplyField): void {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    dialogConfig.panelClass = 'full-screen-modal';
    dialogConfig.autoFocus = true;
    let dialogRef = this.dialog.open(VcdhelpComponent, dialogConfig);
    dialogRef.afterClosed().subscribe(
      data => {
        if (typeof data != 'undefined') {
          this.ctl[fldnm].setValue(data.code);
          // this.vcdtxt = data.adrname;
        }
      }
    );
  }
  onEnter() {
    this.denno = this.usrsrv.convNumber(this.denno);
    this.getHatden(this.denno);
  }
  refresh(): void {
    // if (this.denno >0 ){
    // }
    if (this.mode == 3) {
      this.form.disable();
      // this.usrsrv.disable_mtbl(this.form);
    } else {
      this.form.enable();
      // this.usrsrv.enable_mtbl(this.form);
    }
    this.cdRef.detectChanges();
  }

  dennoHelp() {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    dialogConfig.panelClass = 'full-screen-modal';
    let dialogRef = this.dialog.open(HdnohelpComponent, dialogConfig);

    dialogRef.afterClosed().subscribe(
      data => {
        if (typeof data != 'undefined') {
          this.denno = data.denno;
          // console.log(data);
          this.getHatden(this.denno);
        }
      }
    );
  }

  modeToCre(): void {
    this.mode = 1;
    this.form.reset();
    this.denno = 0;
    this.fax = { ...FAX_EMPTY };
    this.ctl.tcode.setValue(this.usrsrv.staff?.code);
    this.ctl.day.setValue(new Date());
    this.ctl.scode.setValue(this.usrsrv.staff.scode);
    // this.form.get('hdstatus').setValue("0"); 
    this.hmeitbl().frmArr.clear();
    const hmeitbl = this.hmeitbl();
    console.log(hmeitbl.frmArr);
    hmeitbl.addRows(1);
    this.refresh();
  }

  modeToUpd(): void {
    this.mode = 2;
    this.refresh();
    history.replaceState('', '', './frmsupply/' + this.mode + '/' + this.denno);
  }

  cancel(): void {
    if (this.usrsrv.confirmCan(this.shouldConfirmOnBeforeunload())) {
      this.mode = 3;
      this.getHatden(this.denno);
      this.refresh();
      this.form.markAsPristine();
      history.replaceState('', '', './frmsupply/' + this.mode + '/' + this.denno);
    }
  }

  /** 保存ボタンを押せるか（明細の空の行だけが原因のエラーなら押せる。保存の前にその行を消す） */
  canSave(): boolean {
    return validIgnoringEmpty(this.form);
  }

  async save() {
    if (dropEmptyMei(this.form.get('mtbl') as FormArray)) {
      this.hmeitbl().refresh();
    }

    let hatden: HatdenSet = {
      // id: this.usrsrv.compid,
      // denno: this.denno,
      vcode: this.usrsrv.editFrmval(this.form, 'vcode'),
      day: this.usrsrv.editFrmday(this.form, 'day'),
      scode: this.usrsrv.editFrmval(this.form, 'scode'),
      tcode: this.usrsrv.editFrmval(this.form, 'tcode'),
      autoproc: this.usrsrv.editFrmval(this.form, 'autoproc'),
      // mtax: this.usrsrv.editFrmval(this.form,'mtax'),
      dmemo: this.usrsrv.editFrmval(this.form, 'dmemo'),
      inmemo: this.usrsrv.editFrmval(this.form, 'inmemo'),
      gtotal: this.usrsrv.editFrmval(this.form, 'gtotal'),
      // ttotal: this.usrsrv.editFrmval(this.form,'ttotal'),
      tax: this.usrsrv.editFrmval(this.form, 'tax'),
      total: this.usrsrv.editFrmval(this.form, 'total'),
      updated_at: new Date(),
      updated_by: this.usrsrv.staff.code,
      currency: this.usrsrv.editFrmval(this.form, 'currency')
    }

    if (this.mode == 2) {
      let hatmei = this.hmeitbl().getHatmei(this.denno);
      // 在庫の発注数: 読み込んだときの分を引き、今の倉庫・発注日・数量で足す
      const zaiko = [...this.oldHatu, ...this.hmisrv.hatuOf(hatden.scode, hatden.day, hatmei)];
      this.hmisrv.updHatden(this.denno, hatden, hatmei, zaiko)
        .then(async result => {
          // console.log('update_hatden',result);
          // 入荷日を確定した発注明細に、発注入荷待ち（在庫種別 8）の受注明細を古い順に結び付ける
          await this.nyuhik.linkAndNotify(this.denno, hatden.scode);
          this.usrsrv.toastSuc('発注伝票' + this.denno + 'の変更を保存しました');
          this.form.markAsPristine();
          this.cancel();
        }).catch(error => {
          this.usrsrv.toastErr('データベースエラー', '発注伝票' + this.denno + 'の変更保存ができませんでした');
          console.log('error update_hatden', error);
        });
    } else {//新規登録
      this.denno = await this.usrsrv.getNumber('hdenno', 1, this.denno);
      const hatmei = this.hmeitbl().getHatmei(this.denno);
      const trhatden: HatdenNew[] = [{
        ...{
          id: this.usrsrv.compid,
          denno: this.denno,
          //  trhatmeis:hatmei,
          created_at: new Date(),
          created_by: this.usrsrv.staff.code,
          hdstatus: this.hmisrv.getHdsta(hatmei),
        }
        , ...hatden,
      }]
      // console.log(trhatden);
      this.hmisrv.insHatden(trhatden, hatmei, this.hmisrv.hatuOf(hatden.scode, hatden.day, hatmei))
        .then(async result => {
          // console.log('insert_trhat',result);
          await this.nyuhik.linkAndNotify(this.denno, hatden.scode);
          this.usrsrv.toastSuc('発注伝票' + this.denno + 'を新規登録しました');
          this.form.markAsPristine();
          this.cancel();
        }).catch(error => {
          this.usrsrv.toastErr('データベースエラー', '発注伝票の新規登録ができませんでした');
          console.log('error insert_hatden', error);
        });
    }
  }

  getInvalid(): string {
    let tooltip: string = "";
    const ctrls0 = this.form.controls;
    for (const name in ctrls0) {
      if (ctrls0[name].invalid) {
        if (name == 'mtbl') {
          for (let i = 0; i < this.frmArr.length; i++) {
            const ctrls = (this.frmArr.at(i) as FormGroup).controls
            for (const nam in ctrls) {
              if (ctrls[nam].invalid) {
                tooltip += this.usrsrv.getColtxt('trhatmei', nam) + '⇒' + this.usrsrv.getValiderr(ctrls[nam].errors) + '\n';
              }
            }
          }

        } else {
          tooltip += this.usrsrv.getColtxt('trhatden', name) + '⇒' + this.usrsrv.getValiderr(ctrls0[name].errors) + '\n';
        }
      }
    }
    return tooltip;
  }

}
