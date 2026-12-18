import { Component, OnInit, ViewChildren, QueryList, ElementRef, ChangeDetectorRef, ChangeDetectionStrategy, input, viewChild, inject } from '@angular/core';
import { FormBuilder, FormGroup, FormControl, Validators, FormArray, AbstractControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatTableDataSource, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { setSuu1 } from '../share/mei-row';
import { MatDialog, MatDialogConfig } from "@angular/material/dialog";
import { GcdhelpComponent } from './../share/gcdhelp/gcdhelp.component';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
import { StoreService } from './../services/store.service';
import { HatmeiService, HatmeiInput } from './hatmei.service';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';
// import { ToastrService } from 'ngx-toastr';
import { take } from 'rxjs/operators';
import { MatFormField, MatLabel, MatInput, MatSuffix, MatPrefix } from '@angular/material/input';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu';
import { CdkCopyToClipboard } from '@angular/cdk/clipboard';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatIcon } from '@angular/material/icon';
import { TabDirective } from '../core/directives/tabidx/tab.directive';
import { GridNavDirective } from '../core/directives/gridnav.directive';
import { MatTooltip } from '@angular/material/tooltip';
import { NuminputDirective } from '../core/directives/numinput.directive';
import { MatSelect, MatOption } from '@angular/material/select';
import { rowCtl, objectToArray } from '../core/form-helpers';
import { DecimalPipe } from '@angular/common';

/** get_good クエリの結果 */
interface GoodResult {
  msgoods_by_pk: {
    gcode: string; gtext: string; unit: string; ordering: boolean; gskbn: string; zkbn: string | null;
    msggroup: { code: string; gkbn: string; vcode: string };
    msgtankas: { genka: number; taxrate: number; currency: string }[];
  } | null;
}
/** 明細の 1 行のフォーム項目名 */
type RowField = 'chk' | 'line' | 'gcode' | 'gtext' | 'suu' | 'genka' | 'money' | 'taxrate' | 'unit' | 'mmemo' | 'spec' | 'jdenno' | 'jline' | 'day' | 'yday' | 'ydaykbn' | 'inday' | 'mtax';
/** 親フォームのうち、この明細が参照する項目名 */
type ParentField = 'day' | 'mtax';

@Component({
    selector: 'app-hmeitbl',
    templateUrl: './hmeitbl.component.html',
    styleUrls: ['./../tbl.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatFormField, MatLabel, MatInput, FormsModule, MatDatepickerInput, MatDatepickerToggle, MatSuffix, MatDatepicker, MatButton, MatMenuTrigger, MatMenu, MatMenuItem, CdkCopyToClipboard, ReactiveFormsModule, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCheckbox, MatCellDef, MatCell, MatIconButton, MatPrefix, MatIcon, TabDirective, GridNavDirective, MatTooltip, NuminputDirective, MatSelect, MatOption, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow, MatPaginator, DecimalPipe]
})
export class HmeitblComponent implements OnInit {
  private cdRef = inject(ChangeDetectorRef);
  private elementRef = inject(ElementRef);
  private dialog = inject(MatDialog);
  private fb = inject(FormBuilder);
  private apollo = inject(Apollo);
  usrsrv = inject(UserService);
  bunsrv = inject(BunruiService);
  hmisrv = inject(HatmeiService);
  strsrv = inject(StoreService);

  readonly parentForm = input.required<FormGroup>();
  readonly paginator = viewChild(MatPaginator);
  @ViewChildren('gcdInputs')
    gcdInps!: QueryList<ElementRef>;
  private el!: HTMLInputElement;
  dataSource = new MatTableDataSource();
  copyToClipboard!: string;
  navCli = navigator.clipboard;
  yday!: Date;
  displayedColumns = ['chk',
    'line',
    // 'soko',
    'gcode',
    'gtext',
    'suu',
    'genka',
    'money',
    'taxrate',
    'unit',
    'mmemo',
    'spec',
    'jdenno',
    'jline',
    'day',
    'yday',
    'ydaykbn',
    'inday',
    'mtax',
    // 'currency'
  ];

  ngOnInit(): void {
    this.addRows(1);
    this.refresh();
    // console.log(this.parentForm);
  }

  calcTot() {
    let lcgtotal: number = 0;
    // let lcttotal:number=0;
    let lctax: number = 0;
    this.frmArr.controls
      .forEach(control => {
        if (control.value.gcode !== '') {
          const lcmoney: number = control.value.genka * control.value.suu;
          control.patchValue({ money: lcmoney });
          lcgtotal += lcmoney;
          if (control.value.mtax == '0') {
            // lcttotal += lcmoney;
            lctax += (lcmoney * +control.value.taxrate / 100)
            // console.log(lctax);
          }
        }
      })
    this.parentForm().patchValue({ gtotal: lcgtotal, tax: lctax, total: lcgtotal + lctax });
    this.hmisrv.subject.next(true);
    // this.hmisrv.subject.complete();
    this.refresh();
    // console.log(this.frmArr,this.parentForm);
  }

  setAll(chked: boolean) {
    this.frmArr.controls
      .forEach(control => {
        if (control.value.gcode !== '') {
          control.patchValue({ chk: chked });
        }
      })
    this.refresh();
  }

  setYday(ydkbn: string) {
    let i: number = 0;
    this.frmArr.controls
      .forEach(control => {
        if (control.value.chk) {
          control.patchValue({ yday: this.yday, ydaykbn: ydkbn });
          i += 1;
        }
      })
    this.refresh();
    this.usrsrv.toastInf(i + '件変更しました。まだ、保存されていません。');
  }

  // contxtMenu(i: number){
  //   this.gcdHelp(i);
  //   return false;
  // }

  gcdHelp(i: number): void {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    dialogConfig.panelClass = 'full-screen-modal';
    dialogConfig.data = {
      gcode: this.frmArr.controls[i].value.gcode,
      tkbn: ['0', '1']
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

  updGds(i: number, value: string): void {
    let val: string = this.usrsrv.convUpper(value);
    // console.log(this.frmArr.controls[i]);
    rowCtl<RowField>(this.frmArr.controls[i]).gcode.setValue(val);
    const GetGood = gql`
    query get_good($id: smallint!,$gds:String!,$day: date!) {
      msgoods_by_pk(gcode: $gds, id: $id){
        msggroup {
          code
          gkbn
          vcode
        }
        gcode
        gtext
        unit
        ordering
        gskbn
        zkbn
        msgtankas(limit:1,where: {day: {_lte: $day}}, order_by: {day: desc_nulls_last}) {
          genka
          taxrate
          currency
        }
      }
    }`;
    this.apollo.watchQuery<GoodResult>({
      query: GetGood,
      variables: {
        id: this.usrsrv.compid,
        gds: val,
        day: this.usrsrv.formatDate(this.parentCtl().day.value || new Date())
      },
    })
      .valueChanges
      .subscribe(({ data }) => {
        if (!data) {
          return;
        }
        let msgds = (data as GoodResult).msgoods_by_pk;

        if (msgds == null) {
          this.usrsrv.toastWar("商品コード" + val + "は登録されていません");
          rowCtl<RowField>(this.frmArr.controls[i]).gcode.setErrors({ 'incorrect': true });
        } else {
          // console.log(msgds);
          rowCtl<RowField>(this.frmArr.controls[i]).gcode.setErrors(null);
          this.frmArr.controls[i].patchValue(msgds);
          this.frmArr.controls[i].patchValue(msgds.msgtankas[0] ?? {});
          this.frmArr.controls[i].patchValue({ day: this.parentCtl().day.value, mtax: this.parentCtl().mtax.value });
          // 税率は商品マスタ（単価）の税率。単価に税率が無いときは 10（空のままだと保存でエラーになっていた）
          const tr = rowCtl<RowField>(this.frmArr.controls[i]).taxrate;
          if (tr.value == null || String(tr.value).trim() == '') {
            tr.setValue(msgds.msgtankas[0]?.taxrate ?? 10);
          }
          setSuu1(this.frmArr.controls[i]);
          this.calcTot();
        }
        this.hmisrv.subject.next(true);
      }, (error) => {
        console.log('error query get_good', error);
      });
  }

  createRow(i: number, hatmei?: mwI.Hatmei) {
    return this.fb.group({
      chk: [''],
      line: [{ value: i, disabled: true }],
      // soko:[hatmei.soko],
      gcode: [hatmei?.gcode, Validators.required],
      gtext: [hatmei?.gtext],
      suu: [hatmei?.suu, Validators.required],
      genka: [hatmei?.genka],
      money: [hatmei?.money],
      taxrate: [hatmei?.taxrate],
      unit: [hatmei?.msgood.unit],
      mmemo: [hatmei?.mmemo],
      spec: [hatmei?.spec],
      jdenno: [hatmei?.jdenno],
      jline: [hatmei?.jline],
      day: [hatmei?.day],
      yday: [hatmei?.yday],
      ydaykbn: [hatmei?.ydaykbn],
      inday: [hatmei?.inday],
      mtax: [hatmei?.mtax],
      // currency:[hatmei?.currency]
    });
  }

  delRow(row: number) {
    this.frmArr.removeAt(row);
    this.autoFil();
  }
  insRow(row: number) {
    this.frmArr.insert(row, this.createRow(row));
    this.autoFil();
  }
  autoFil() {
    let i: number = 0;
    this.frmArr.controls
      .forEach(control => {
        control.patchValue({ line: i + 1 });
        i = i + 1;
      })
    this.refresh();
  }
  addRows(rows: number) {
    for (let i = 0; i < rows; i++) {
      this.frmArr.push(this.createRow(i + 1));
    }
    this.refresh();
  }
  private parentCtl(): Record<ParentField, AbstractControl> {
    return this.parentForm().controls as Record<ParentField, AbstractControl>;
  }
  get frmArr(): FormArray {
    // console.log(this.parentForm);    
    return this.parentForm().get('mtbl') as FormArray;
  }

  frmVal(i: number, fld: string): string {
    return this.frmArr.getRawValue()[i][fld];
  }
  pasteFromClipboard(flg: boolean) {
    // if(navigator.clipboard){
    navigator.clipboard.readText()
      .then((text) => {
        console.log(text);
        let rowData = text.split("\n");
        this.insRows(rowData, flg);
        this.parentForm().markAsDirty();
      });
    // }
  }
  // pasteData(event: ClipboardEvent,flg:boolean) {
  //   let clipboardData = event.clipboardData;
  //   let pastedText = clipboardData.getData("text");
  //   let rowData = pastedText.split("\n");
  //   this.insRows(rowData,flg);
  //   this.parentForm.markAsDirty();
  //   // console.log(rowData);
  // }
  insRows(rowData: string[], flg: boolean) {
    let i: number = 0;
    if (flg) {
      this.frmArr.clear();
    } else {
      i = this.frmArr.length;
    }
    rowData.forEach((row) => {
      let col = row.split("\t");
      if (col[0] != "") {
        let hmei: mwI.Hatmei = {
          line: i,
          day: this.usrsrv.formatDate(),
          // soko:this.parentForm.get('soko').value,
          gcode: col[0],
          gtext: '',
          suu: +col[1],
          genka: 0,
          money: 0,
          taxrate: '',
          msgood: { unit: '' },
          mmemo: '',
          spec: '',
          jdenno: +col?.[2],
          jline: +col?.[3],
          yday: null,
          ydaykbn: '',
          inday: null,
          mtax: ''
          // currency:''
        }
        this.frmArr.push(this.createRow(i + 1, hmei));
        // console.log(this.updateRow(i+1,hmei));
        this.updGds(i, col[0]);
        i += 1;
      };
    });
    this.refresh();
  }
  copyData() {
    this.copyToClipboard = objectToArray(this.displayedColumns);
    this.frmArr.getRawValue().forEach(row => {
      if (row.gcode !== '') {
        this.copyToClipboard += objectToArray(row);
      }
    })
    this.usrsrv.toastInf('クリップボードにコピーしました');
  }
  getHatmei(dno: number) {
    let hatmei: HatmeiInput[] = [];
    this.frmArr.controls
      .forEach(control => {
        hatmei.push({
          id: this.usrsrv.compid,
          denno: dno,
          line: this.usrsrv.editFrmval(control, 'line'),
          day: this.usrsrv.editFrmday(control, 'day'),
          inday: this.usrsrv.editFrmval(control, 'inday'),
          gcode: this.usrsrv.editFrmval(control, 'gcode'),
          gtext: this.usrsrv.editFrmval(control, 'gtext'),
          suu: this.usrsrv.editFrmval(control, 'suu'),
          genka: this.usrsrv.editFrmval(control, 'genka'),
          money: this.usrsrv.editFrmval(control, 'money'),
          taxrate: this.usrsrv.editFrmval(control, 'taxrate'),
          // unit:this.usrsrv.editFrmval(control,'unit'),
          mmemo: this.usrsrv.editFrmval(control, 'mmemo'),
          spec: this.usrsrv.editFrmval(control, 'spec'),
          jdenno: this.usrsrv.editFrmval(control, 'jdenno'),
          jline: this.usrsrv.editFrmval(control, 'jline'),
          yday: this.usrsrv.editFrmday(control, 'yday'),
          ydaykbn: this.usrsrv.editFrmval(control, 'ydaykbn'),
          mtax: this.usrsrv.editFrmval(control, 'mtax')
        });
      });
    return hatmei;
  }
  refresh(): void {
    this.dataSource.paginator = this.paginator() ?? null;
    this.dataSource.data = this.frmArr.controls;
  }

  setHatmei() {
    this.frmArr.clear();
    let i: number = 0;
    console.log(this.hmisrv.hatmei);
    this.hmisrv.hatmei.forEach(e => {
      this.frmArr.push(this.createRow(i + 1, e));
      i += 1;
    });
    this.refresh();
  }

  /** 最後の明細の最後の欄で Enter（No.9）。品番が入っていれば新しい行を足し、その品番の欄へ進む */
  addLastRow() {
    const last = this.frmArr.length - 1;
    if (this.frmArr.enabled && last >= 0 && String(this.frmArr.getRawValue()[last]?.gcode ?? '').trim() !== '') {
      this.addNewrow(last);
    }
  }

  addNewrow(i: number) {

    this.gcdInps.changes.pipe(take(1)).subscribe({
      next: changes => {
        changes.last.nativeElement.focus()
        // console.log(changes.last);
      }
    })
    // console.log(i,this.frmArr.length);
    if (i + 1 == this.frmArr.length) {
      this.frmArr.push(this.createRow(i + 2));
    }
    this.refresh();
    // console.log(this.gcdInps);
    // this.gcdInps.last.nativeElement.focus();
    // ((this.frmArr.at(i+1) as FormGroup).controls['gcode']as any).nativeElement = this.elementRef.nativeElement;
    // ((this.frmArr.at(i+1) as FormGroup).controls['gcode']as any).nativeElement.focus();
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
}
