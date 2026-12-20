import { Component, OnInit, ChangeDetectorRef, ChangeDetectionStrategy, inject } from '@angular/core';
import { MatTableDataSource, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow } from '@angular/material/table';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialog, MatDialogConfig, MatDialogTitle, MatDialogContent, MatDialogActions } from "@angular/material/dialog";
import { SpdethelpComponent, Nymat } from './../share/spdethelp/spdethelp.component';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
// import { StockService } from './../services/stock.service';
// import { ToastrService } from 'ngx-toastr';
import { Apollo } from 'apollo-angular';
import * as Query from './queries.frms';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { MatFormField, MatInput, MatSuffix } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

/** get_nymat クエリの結果（入荷予定） */
interface NymatResult { vnymat: Nymat[] }

export class Jmzai {
  eda!: number;
  gcode!: string;
  suu!: number;
  genka!: number;
  spec!: string;
  spdet!: string;
}

@Component({
    selector: 'app-jmzaitbl',
    templateUrl: './jmzaitbl.component.html',
    styleUrls: ['./../tbl.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatButton, MatDialogTitle, CdkScrollable, MatDialogContent, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatFormField, MatSelect, FormsModule, MatOption, MatInput, MatIconButton, MatSuffix, MatIcon, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow, MatDialogActions]
})
export class JmzaitblComponent implements OnInit {
  private dialogRef = inject<MatDialogRef<JmzaitblComponent>>(MatDialogRef);
  private dialog = inject(MatDialog);
  private apollo = inject(Apollo);
  usrsrv = inject(UserService);
  bunsrv = inject(BunruiService);

  dataSource: MatTableDataSource<Jmzai> = new MatTableDataSource();
  scode: string;
  displayedColumns = ['eda', 'gcode', 'suu', 'genka', 'pable', 'spec', 'spdet'];
  constructor() {
    const data = inject(MAT_DIALOG_DATA);

    this.dataSource.data = data.tbldata;
    this.scode = data.scode;
  }

  ngOnInit(): void {


  }
  spdetHelp(i: number): void {
    let dialogConfig = new MatDialogConfig();
    dialogConfig.width = '100vw';
    dialogConfig.height = '98%';
    // 割り当てで残りの数が変わるので、押すたびに読み直す
    this.apollo.query<NymatResult>({
      query: Query.GetTran,
      variables: {
        id: this.usrsrv.compid,
        gcd: this.dataSource.data[i].gcode
      },
      fetchPolicy: 'network-only'
    })
      .subscribe(({ data, error }) => {
        if (!data) {
          console.log('error get_nymat', error);
          this.usrsrv.toastErr('入荷予定', '読めませんでした');
          return;
        }
        const result = data as NymatResult;
        if (result.vnymat.length == 0) {
          this.usrsrv.toastWar("入荷予定が見つかりません");
        } else {
          dialogConfig.data = {
            nymat: result.vnymat,
            suu: this.dataSource.data[i].suu
          };
          let dialogRef = this.dialog.open(SpdethelpComponent, dialogConfig);

          dialogRef.afterClosed().subscribe(
            data => {
              if (typeof data != 'undefined') {
                // console.log(data,data.denno || '_' || data.line);
                this.dataSource.data[i].spec = '8';
                this.dataSource.data[i].spdet = data.denno + '_' + data.line;
              }
            }
          );
        }

      });

  }

  edited(selected: Jmzai[]) {
    this.dialogRef.close(selected);
  }

  close() {
    this.dialogRef.close();
  }
}
