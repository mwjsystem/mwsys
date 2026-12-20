import { Component, OnInit, ElementRef, ChangeDetectorRef, ChangeDetectionStrategy, viewChild, inject } from '@angular/core';
import { MatTableDataSource, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialog, MatDialogConfig, MatDialogActions, MatDialogTitle, MatDialogContent } from "@angular/material/dialog";
import { GcdhelpComponent } from './../gcdhelp/gcdhelp.component';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { MatSpinner } from '@angular/material/progress-spinner';
import { Subject } from 'rxjs';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';
import { UserService } from './../../services/user.service';
import { HasuraWhere } from './../help-where';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { MatToolbar } from '@angular/material/toolbar';
import { MatFormField, MatLabel, MatInput, MatSuffix } from '@angular/material/input';
import { FormsModule } from '@angular/forms';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { VcdtxtPipe } from '../../core/pipes/vcdtxt.pipe';
// import { StaffService } from './../../services/staff.service';
// import { BunruiService } from './../../services/bunrui.service';

interface Hatmei {
  denno: number;
  line: number;
  day: Date;
  yday: Date;
  ydaykbn: string;
  // vcode: string;
  // scode: string;
  // tcode: number;
  gcode: string;
  gtext: string;
  suu: number;
  // tsuu: number;
  hatzn: number;
  mbiko: string;
  genka: number;
  money: number;
  spec: string;
  mtax: string;
  taxrate: string;
  msgood: { unit: string; };
}

/** get_hatmei クエリの結果 */
interface HatmeiResult { vhatzn: Hatmei[] }
@Component({
    selector: 'app-hmeihelp',
    templateUrl: './hmeihelp.component.html',
    styleUrls: ['./../../help.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatButton, MatDialogActions, MatDialogTitle, MatPaginator, CdkScrollable, MatDialogContent, MatToolbar, MatFormField, MatLabel, MatInput, FormsModule, MatDatepickerInput, MatDatepickerToggle, MatSuffix, MatDatepicker, MatIconButton, MatIcon, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow, VcdtxtPipe]
})
export class HmeihelpComponent implements OnInit {
  usrsrv = inject(UserService);
  cdRef = inject(ChangeDetectorRef);
  private apollo = inject(Apollo);
  private overlay = inject(Overlay);
  private dialog = inject(MatDialog);
  private dialogRef = inject<MatDialogRef<HmeihelpComponent>>(MatDialogRef);

  readonly paginator = viewChild(MatPaginator);
  overlayRef = this.overlay.create({
    hasBackdrop: true,
    positionStrategy: this.overlay
      .position().global().centerHorizontally().centerVertically()
  });
  dataSource = new MatTableDataSource<Hatmei>([]);
  subject = new Subject<Hatmei[]>();
  observe = this.subject.asObservable();
  displayedColumns = [
    'denno',
    'line',
    'day',
    'yday',
    'ydaykbn',
    // 'inday',
    // 'vcode',
    // 'scode',
    // 'tcode',
    'gcode',
    'gtext',
    'suu',
    // 'tsuu',
    'hatzn',
    'mbiko'
    // 'genka',
    // 'money',
    // 'spec',
    // 'mtax',
    // 'taxrate'
  ];

  fvcd: string = "";
  fgcd: string = "";
  fday: Date = new Date();

  constructor() {
    const data = inject(MAT_DIALOG_DATA);

    this.fvcd = (data?.vcode ?? '');
    this.fgcd = (data?.gcode ?? '');
  }

  ngOnInit(): void {
    // this.ftcd = this.usrsrv.staff?.code;
    this.fday.setMonth(this.fday.getMonth() - 1);
  }

  get_hatmei(): void {
    let varWh: HasuraWhere = { "where": { "_and": [{ "id": { "_eq": this.usrsrv.compid } }] } };
    if (this.fvcd) {
      varWh.where._and.push({ "vcode": { "_eq": this.fvcd } });
    }
    if (this.fday) {
      varWh.where._and.push({ "day": { "_gt": this.fday } });
    }
    // if (this.fhdst.length > 0) {
    //   varWh.where._and.push({ "hdstatus": { "_in": this.fhdst } });
    // }
    if (this.fgcd) {
      varWh.where._and.push({ "gcode": { "_eq": this.fgcd } });
    }
    varWh.where._and.push({ "hatzn": { "_gt": 0 } });

    const GetTran = gql`
    query get_hatmei($where:vhatzn_bool_exp!) {
      vhatzn(where:$where, order_by:{denno: asc}) {
        denno
        line
        day
        gcode
        gtext
        yday
        ydaykbn
        suu
        hatzn
        mbiko: mmemo
        genka
        money
        spec
        mtax
        taxrate
        msgood{
          unit
        }
      }
    }`;
    if (!this.overlayRef.hasAttached()) {
      this.overlayRef.attach(new ComponentPortal(MatSpinner));
    }
    this.apollo.watchQuery<HatmeiResult>({
      query: GetTran,
      variables: varWh
    })
      .valueChanges
      .subscribe(({ data }) => {
        // console.log(data);
        if (!data) {
          return;
        }
        const result = data as HatmeiResult;
        if (result.vhatzn.length == 0) {
          this.usrsrv.toastWar("条件に合うデータが見つかりませんでした");
        } else {
          let srcdata: Hatmei[] = [];
          result.vhatzn.forEach(element => {
            srcdata.push(element);
          });
          this.dataSource = new MatTableDataSource<Hatmei>(srcdata);
          this.dataSource.paginator = this.paginator() ?? null;
        }
        this.overlayRef.detach();
        this.cdRef.detectChanges();
      }, (error) => {
        console.log('error query get_vhatzn', error);
        this.overlayRef.detach();
      });

  }
  gcdHelp(): void {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    dialogConfig.panelClass = 'full-screen-modal';
    dialogConfig.data = {
      gcode: this.fgcd,
      tkbn: ['0', '1']
    };
    let dialogRef = this.dialog.open(GcdhelpComponent, dialogConfig);

    dialogRef.afterClosed().subscribe(
      data => {
        if (typeof data != 'undefined') {
          this.fgcd = data.gcode;

        }
      }
    );
  }
  sel_dno(selected: Hatmei) {
    this.dialogRef.close(selected);
  }

  close() {
    this.dialogRef.close();
  }
}
